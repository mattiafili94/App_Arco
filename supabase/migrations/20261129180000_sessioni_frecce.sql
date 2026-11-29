-- App per l'orologio, PR 9 (docs/piani/orologio/): le sessioni del contafrecce.
--
-- Le frecce contate sull'orologio in allenamento libero arrivano come SESSIONI, ognuna con il suo id e il tipo
-- d'arco. Si sommano a parte rispetto a `allenamento_giorni.frecce_libere` (che scrive il telefono): così orologio e
-- telefono non si pestano i piedi. Le scrive solo l'orologio (`orologio_invia_sessioni`); il telefono le legge.

create table public.sessioni_frecce (
  -- Generato sull'orologio: la stessa sessione mandata due volte è una riga sola.
  id uuid primary key,
  atleta_id uuid not null references public.atleti (id) on delete cascade,
  giorno date not null,
  frecce integer not null check (frecce between 0 and 2000),
  -- I codici di DIVISIONI (packages/shared/src/atleti.ts).
  arco text not null check (arco in ('OL', 'CO', 'AN', 'AI', 'LB')),
  iniziata_il timestamptz not null,
  -- Quando l'orologio l'ha modificata (ora dell'orologio): vince la più recente.
  modificato_il timestamptz not null,
  eliminata boolean not null default false,
  aggiornato_il timestamptz not null default now()
);

comment on table public.sessioni_frecce is
  'Le sessioni del contafrecce dell''orologio: frecce libere in più rispetto ad allenamento_giorni. Privato.';

create index sessioni_frecce_atleta on public.sessioni_frecce (atleta_id, giorno);
create index sessioni_frecce_cambiamenti on public.sessioni_frecce (aggiornato_il, id);

create trigger sessioni_frecce_data_modifica
before update on public.sessioni_frecce
for each row execute function public.aggiorna_data_modifica();

create trigger sessioni_frecce_eliminazione after delete on public.sessioni_frecce
for each row execute function public.registra_eliminazione('id');

alter table public.sessioni_frecce enable row level security;
revoke all on table public.sessioni_frecce from anon, authenticated;
grant select on table public.sessioni_frecce to authenticated;
grant select, insert, update, delete on table public.sessioni_frecce to service_role;

-- La leggono l'atleta e gli allenatori che lo seguono, come il resto dell'allenamento.
create policy "Atleta e allenatore vedono le sessioni del contafrecce" on public.sessioni_frecce
for select to authenticated using (public.allenamento_accessibile(atleta_id));

-- Le sessioni mandate dall'orologio. Tutto ripetibile: rimandare la stessa cosa non cambia niente.
--
-- p_sessioni: [{"id", "giorno", "frecce", "arco", "iniziata_il", "modificato_il", "eliminata"}]
-- Risposta:   {"accettate": [<id>], "rifiutate": [{"id": <id>, "motivo": …}]}
-- Motivi: `data_futura`, `non_trovata`.
--
-- - Per `id` vince `modificato_il` più recente (a parità resta quella già salvata).
-- - Un valore non ammesso (frecce, arco, campo mancante) è un errore: non si salva niente della richiesta.
create function public.orologio_invia_sessioni(p_segreto text, p_sessioni jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orologio uuid;
  v_atleta uuid;
  v_domani timestamptz := now() + interval '1 day';
  v_sessione record;
  v_accettate jsonb := '[]'::jsonb;
  v_rifiutate jsonb := '[]'::jsonb;
begin
  select o.orologio_id, o.atleta_id into v_orologio, v_atleta from public.orologio_di(p_segreto) o;
  if v_orologio is null then
    raise exception 'Orologio non collegato' using errcode = '42501';
  end if;

  -- Una riga per id (la più recente, se la richiesta la ripete), sempre nello stesso ordine.
  for v_sessione in
    select distinct on (n.id) n.*
    from jsonb_to_recordset(coalesce(p_sessioni, '[]'::jsonb))
      as n(id uuid, giorno date, frecce integer, arco text, iniziata_il timestamptz, modificato_il timestamptz,
           eliminata boolean)
    order by n.id, n.modificato_il desc
  loop
    -- Date più avanti di un giorno (orologio con la data sbagliata).
    if v_sessione.giorno > current_date + 1
       or v_sessione.iniziata_il > v_domani
       or v_sessione.modificato_il > v_domani then
      v_rifiutate := v_rifiutate || jsonb_build_object('id', v_sessione.id, 'motivo', 'data_futura');
      continue;
    end if;

    insert into public.sessioni_frecce as x
      (id, atleta_id, giorno, frecce, arco, iniziata_il, modificato_il, eliminata)
    values (
      v_sessione.id, v_atleta, v_sessione.giorno, v_sessione.frecce, v_sessione.arco, v_sessione.iniziata_il,
      v_sessione.modificato_il, coalesce(v_sessione.eliminata, false)
    )
    on conflict (id) do update
    set giorno = excluded.giorno,
        frecce = excluded.frecce,
        arco = excluded.arco,
        iniziata_il = excluded.iniziata_il,
        modificato_il = excluded.modificato_il,
        eliminata = excluded.eliminata
    where x.atleta_id = excluded.atleta_id and x.modificato_il < excluded.modificato_il;

    -- Di un altro atleta: non si è toccata, e non si dice di chi è.
    if exists (
      select 1 from public.sessioni_frecce s where s.id = v_sessione.id and s.atleta_id = v_atleta
    ) then
      v_accettate := v_accettate || to_jsonb(v_sessione.id);
    else
      v_rifiutate := v_rifiutate || jsonb_build_object('id', v_sessione.id, 'motivo', 'non_trovata');
    end if;
  end loop;

  update public.orologi o set usato_il = now() where o.id = v_orologio;
  return jsonb_build_object('accettate', v_accettate, 'rifiutate', v_rifiutate);
end;
$$;

revoke all on function public.orologio_invia_sessioni(text, jsonb) from public, anon, authenticated;
grant execute on function public.orologio_invia_sessioni(text, jsonb) to anon;

-- La sincronizzazione: la tabella nuova entra nel giro unico ---------------------------------------------------
-- La funzione con le tabelle è `cambiamenti_dati` (20261129160000_versione_minima.sql); `cambiamenti`, quella che
-- chiama l'app, resta com'è. Uguale a prima, con `sessioni_frecce` in fondo all'elenco: le app non ancora
-- aggiornate ricevono prima le tabelle che conoscono e la ignorano. `create or replace` tiene i permessi.
create or replace function public.cambiamenti_dati(
  p_cursori jsonb default '{}',
  p_eliminazione bigint default null,
  p_limite integer default 2000
) returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  -- Le tabelle del telefono, come in apps/web/src/sync/tabelle.ts: nome, chiave e (se non tutte) le colonne.
  v_tabelle constant jsonb := $t$[
    {"nome": "atleti", "chiave": ["id"],
     "colonne": ["id", "matricola", "nome", "cognome", "ruolo", "attivo", "ha_accesso", "allenatore",
                 "tecnico_regionale", "classe", "genere", "aggiornato_il"]},
    {"nome": "gare", "chiave": ["codice"]},
    {"nome": "inviti", "chiave": ["gara_codice"]},
    {"nome": "partecipazioni", "chiave": ["atleta_id", "gara_codice", "divisione"]},
    {"nome": "classifiche", "chiave": ["gara_codice", "categoria", "ordine"]},
    {"nome": "allenatori_atleti", "chiave": ["allenatore_id", "atleta_id"]},
    {"nome": "allenamento_giorni", "chiave": ["atleta_id", "giorno"]},
    {"nome": "simulazioni", "chiave": ["id"]},
    {"nome": "sondaggi", "chiave": ["gara_codice"]},
    {"nome": "risposte_sondaggio", "chiave": ["gara_codice", "atleta_id"]},
    {"nome": "sessioni_frecce", "chiave": ["id"]}
  ]$t$::jsonb;
  v_limite integer := least(greatest(coalesce(p_limite, 2000), 1), 5000);
  v_resto integer;
  v_altro boolean := false;
  v_eliminazioni jsonb := '[]'::jsonb;
  v_ultima bigint;
  v_risultato jsonb := '{}'::jsonb;
  v_tabella jsonb;
  v_nome text;
  v_chiave text[];
  v_colonne text;
  v_cursore jsonb;
  v_condizione text;
  v_righe jsonb;
  v_n integer;
  v_ultima_riga jsonb;
begin
  -- Prima le eliminazioni.
  if p_eliminazione is null then
    -- Primo giro: la copia è vuota, niente da togliere. Si dice solo fin dove arriva il registro.
    select coalesce(max(e.id), 0) into v_ultima from public.eliminazioni e;
    v_resto := v_limite;
  else
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'tabella', e.tabella, 'chiave', e.chiave) order by e.id), '[]')
    into v_eliminazioni
    from (
      select x.id, x.tabella, x.chiave from public.eliminazioni x
      where x.id > p_eliminazione order by x.id limit v_limite + 1
    ) e;
    v_n := jsonb_array_length(v_eliminazioni);
    if v_n > v_limite then
      -- Una in più del limite: c'è altro. Si toglie l'ultima (si riprende da lì).
      v_eliminazioni := v_eliminazioni - v_limite;
      v_n := v_limite;
      v_altro := true;
    end if;
    v_ultima := coalesce((v_eliminazioni -> -1 ->> 'id')::bigint, p_eliminazione);
    v_resto := v_limite - v_n;
  end if;

  -- Poi le righe, tabella per tabella, finché c'è posto.
  for v_tabella in select value from jsonb_array_elements(v_tabelle) loop
    if v_resto = 0 then
      v_altro := true;
      exit;
    end if;
    v_nome := v_tabella ->> 'nome';
    v_chiave := array(select jsonb_array_elements_text(v_tabella -> 'chiave'));
    v_colonne := coalesce(
      (select string_agg(format('t.%I', c), ', ') from jsonb_array_elements_text(v_tabella -> 'colonne') c),
      't.*'
    );
    v_cursore := p_cursori -> v_nome;
    if v_cursore is null or jsonb_typeof(v_cursore) <> 'object' then
      v_condizione := 'true';
    elsif v_cursore ? 'dal' then
      v_condizione := 't.aggiornato_il >= ($1 ->> ''dal'')::timestamptz';
    else
      -- "Dopo l'ultima riga ricevuta". I valori del cursore prendono i tipi delle colonne della tabella.
      v_condizione := format(
        '(t.aggiornato_il, %s) > (c.aggiornato_il, %s)',
        (select string_agg(format('t.%I', k), ', ') from unnest(v_chiave) k),
        (select string_agg(format('c.%I', k), ', ') from unnest(v_chiave) k)
      );
    end if;

    -- Una riga in più del posto rimasto: se arriva, la tabella ha altro.
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(r) order by r.aggiornato_il, %s), ''[]''::jsonb)
       from (
         select %s from public.%I t, jsonb_populate_record(null::public.%I, $1) c
         where %s
         order by t.aggiornato_il, %s
         limit $2
       ) r',
      (select string_agg(format('r.%I', k), ', ') from unnest(v_chiave) k),
      v_colonne, v_nome, v_nome, v_condizione,
      (select string_agg(format('t.%I', k), ', ') from unnest(v_chiave) k)
    )
    into v_righe
    using coalesce(v_cursore, '{}'::jsonb), v_resto + 1;

    v_n := jsonb_array_length(v_righe);
    if v_n > v_resto then
      v_righe := v_righe - v_resto;
      v_n := v_resto;
      v_altro := true;
    end if;
    if v_n > 0 then
      v_ultima_riga := v_righe -> -1;
      v_risultato := v_risultato || jsonb_build_object(v_nome, jsonb_build_object(
        'righe', v_righe,
        'cursore', jsonb_build_object('aggiornato_il', v_ultima_riga -> 'aggiornato_il')
          || (select jsonb_object_agg(k, v_ultima_riga -> k) from unnest(v_chiave) k)
      ));
    end if;
    v_resto := v_resto - v_n;
  end loop;

  return jsonb_build_object(
    'tabelle', v_risultato,
    'eliminazioni', v_eliminazioni,
    'ultima_eliminazione', v_ultima,
    'altro', v_altro
  );
end;
$$;
