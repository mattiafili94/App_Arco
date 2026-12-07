-- Piano di dicembre, scheda F: le tacche del mirino (private come l'allenamento).
--
-- Per ogni atleta, per ogni arco (divisione) e disciplina (indoor, outdoor, campagna):
-- - `tacche_mirino`: il valore della tacca (due decimali) a ogni distanza, con una nota facoltativa;
-- - `posizioni_mirino`: la posizione del mirino (l'estensione della barra), un intero da 0 a 12.
--
-- Regole, come per l'allenamento (20261111120000_allenamento.sql):
-- - le leggono l'atleta e gli allenatori che lo seguono (`allenamento_accessibile`); le scrive solo l'atleta
--   (`allenamento_proprio`), mai l'allenatore;
-- - nessuna scrittura diretta: si salva con `salva_tacca_mirino` e `salva_posizione_mirino`, che fanno vincere la
--   modifica PIÙ RECENTE (ora del telefono, `modificato_il`; a parità resta quella del server);
-- - una tacca tolta resta come riga `eliminata` (serve alla sincronizzazione, come le sessioni del contafrecce);
-- - ogni riga ha `aggiornato_il` (ora del server): i telefoni scaricano solo le novità.

create table public.tacche_mirino (
  atleta_id uuid not null references public.atleti (id) on delete cascade,
  -- I codici di DIVISIONI (packages/shared/src/atleti.ts).
  divisione text not null check (divisione in ('OL', 'CO', 'AN', 'AI', 'LB')),
  disciplina text not null check (disciplina in ('indoor', 'outdoor', 'campagna')),
  -- Metri.
  distanza integer not null check (distanza between 1 and 100),
  valore numeric(5, 2) not null check (valore >= 0),
  nota text not null default '' check (char_length(nota) <= 200),
  -- "Tolta": la riga resta, sparisce dalle liste.
  eliminata boolean not null default false,
  -- Quando l'atleta ha fatto la modifica (ora del suo telefono): vince la più recente.
  modificato_il timestamptz not null,
  aggiornato_il timestamptz not null default now(),
  primary key (atleta_id, divisione, disciplina, distanza)
);

comment on table public.tacche_mirino is
  'Le tacche del mirino di un atleta: valore per arco, disciplina e distanza. Privato.';

create index tacche_mirino_cambiamenti on public.tacche_mirino (aggiornato_il, atleta_id);

create table public.posizioni_mirino (
  atleta_id uuid not null references public.atleti (id) on delete cascade,
  divisione text not null check (divisione in ('OL', 'CO', 'AN', 'AI', 'LB')),
  disciplina text not null check (disciplina in ('indoor', 'outdoor', 'campagna')),
  -- La posizione del mirino (estensione della barra); `null` = non impostata.
  posizione integer check (posizione between 0 and 12),
  modificato_il timestamptz not null,
  aggiornato_il timestamptz not null default now(),
  primary key (atleta_id, divisione, disciplina)
);

comment on table public.posizioni_mirino is
  'La posizione del mirino (0-12) di un atleta, per arco e disciplina. Privato.';

create index posizioni_mirino_cambiamenti on public.posizioni_mirino (aggiornato_il, atleta_id);

create trigger tacche_mirino_data_modifica
before update on public.tacche_mirino
for each row execute function public.aggiorna_data_modifica();

create trigger posizioni_mirino_data_modifica
before update on public.posizioni_mirino
for each row execute function public.aggiorna_data_modifica();

-- Se l'atleta viene eliminato spariscono anche le sue righe: i telefoni lo sanno dal registro delle eliminazioni.
create trigger tacche_mirino_eliminazione after delete on public.tacche_mirino
for each row execute function public.registra_eliminazione('atleta_id', 'divisione', 'disciplina', 'distanza');

create trigger posizioni_mirino_eliminazione after delete on public.posizioni_mirino
for each row execute function public.registra_eliminazione('atleta_id', 'divisione', 'disciplina');

alter table public.tacche_mirino enable row level security;
alter table public.posizioni_mirino enable row level security;

revoke all on table public.tacche_mirino from anon, authenticated;
revoke all on table public.posizioni_mirino from anon, authenticated;
grant select on table public.tacche_mirino to authenticated;
grant select on table public.posizioni_mirino to authenticated;
grant select, insert, update, delete on table public.tacche_mirino to service_role;
grant select, insert, update, delete on table public.posizioni_mirino to service_role;

create policy "Atleta e allenatore vedono le tacche" on public.tacche_mirino
for select to authenticated using (public.allenamento_accessibile(atleta_id));

create policy "Atleta e allenatore vedono le posizioni del mirino" on public.posizioni_mirino
for select to authenticated using (public.allenamento_accessibile(atleta_id));

-- Salva una tacca (o la toglie, con `p_eliminata`). Se sul server c'è già una modifica più recente, resta quella.
-- Restituisce sempre la riga che vale adesso. Solo l'atleta, non l'allenatore.
create function public.salva_tacca_mirino(
  p_atleta uuid,
  p_divisione text,
  p_disciplina text,
  p_distanza integer,
  p_valore numeric,
  p_nota text,
  p_eliminata boolean,
  p_modificato_il timestamptz
) returns public.tacche_mirino
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.tacche_mirino;
begin
  if not public.allenamento_proprio(p_atleta) then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;

  insert into public.tacche_mirino
    (atleta_id, divisione, disciplina, distanza, valore, nota, eliminata, modificato_il)
  values
    (p_atleta, p_divisione, p_disciplina, p_distanza, p_valore, coalesce(p_nota, ''),
     coalesce(p_eliminata, false), p_modificato_il)
  on conflict (atleta_id, divisione, disciplina, distanza) do update
  set valore = excluded.valore,
      nota = excluded.nota,
      eliminata = excluded.eliminata,
      modificato_il = excluded.modificato_il
  where public.tacche_mirino.modificato_il < excluded.modificato_il;

  select * into r from public.tacche_mirino
  where atleta_id = p_atleta and divisione = p_divisione and disciplina = p_disciplina
    and distanza = p_distanza;
  return r;
end;
$$;

revoke all on function public.salva_tacca_mirino(uuid, text, text, integer, numeric, text, boolean, timestamptz)
  from public, anon;
grant execute on function public.salva_tacca_mirino(uuid, text, text, integer, numeric, text, boolean, timestamptz)
  to authenticated;

-- Salva la posizione del mirino (0-12, o `null` = non impostata): come sopra, vince la modifica più recente.
create function public.salva_posizione_mirino(
  p_atleta uuid,
  p_divisione text,
  p_disciplina text,
  p_posizione integer,
  p_modificato_il timestamptz
) returns public.posizioni_mirino
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.posizioni_mirino;
begin
  if not public.allenamento_proprio(p_atleta) then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;

  insert into public.posizioni_mirino (atleta_id, divisione, disciplina, posizione, modificato_il)
  values (p_atleta, p_divisione, p_disciplina, p_posizione, p_modificato_il)
  on conflict (atleta_id, divisione, disciplina) do update
  set posizione = excluded.posizione,
      modificato_il = excluded.modificato_il
  where public.posizioni_mirino.modificato_il < excluded.modificato_il;

  select * into r from public.posizioni_mirino
  where atleta_id = p_atleta and divisione = p_divisione and disciplina = p_disciplina;
  return r;
end;
$$;

revoke all on function public.salva_posizione_mirino(uuid, text, text, integer, timestamptz) from public, anon;
grant execute on function public.salva_posizione_mirino(uuid, text, text, integer, timestamptz) to authenticated;

-- La sincronizzazione: le tabelle nuove entrano nel giro unico ---------------------------------------------------
-- Uguale a 20261129180000_sessioni_frecce.sql, con `tacche_mirino` e `posizioni_mirino` in fondo all'elenco: le app
-- non ancora aggiornate ricevono prima le tabelle che conoscono e le ignorano. `create or replace` tiene i permessi.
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
    {"nome": "sessioni_frecce", "chiave": ["id"]},
    {"nome": "tacche_mirino", "chiave": ["atleta_id", "divisione", "disciplina", "distanza"]},
    {"nome": "posizioni_mirino", "chiave": ["atleta_id", "divisione", "disciplina"]}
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
