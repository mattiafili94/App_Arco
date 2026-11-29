-- Ottimizzazioni, PR 2 (Mattia, 29/11/2026): la sincronizzazione in una sola richiesta, senza righe saltate.
--
-- Prima il telefono faceva una richiesta per tabella (10) più una per le eliminazioni, e scaricava a pagine per
-- POSIZIONE ("dalla riga 1.000 alla 1.999"): se tra una pagina e l'altra il server eliminava o sostituiva righe
-- (una classifica risalvata), le righe dopo scivolavano indietro e la pagina seguente ne saltava qualcuna, per
-- sempre.
--
-- `cambiamenti` restituisce in UNA risposta le novità di tutte le tabelle del telefono
-- (apps/web/src/sync/tabelle.ts) e le eliminazioni nuove. Le pagine vanno per CHIAVE: "dopo l'ultima riga
-- ricevuta", confrontando (aggiornato_il, chiave…): le righe di una classifica salvata insieme hanno lo stesso
-- `aggiornato_il`, per questo serve anche la chiave completa.
--
-- Regole:
-- - `security invoker`: valgono le regole di accesso (RLS) di chi chiama. Allenamento e simulazioni restano
--   privati (`allenamento_accessibile`), il resto lo vedono i membri; degli atleti escono solo le colonne che
--   servono al telefono (mai `utente_id`).
-- - `stable`: tutte le letture della funzione vedono lo stesso istante del database. Le eliminazioni vengono
--   PRIMA delle righe: se superano il limite, la risposta ha solo eliminazioni (e "altro": true). Così una riga
--   eliminata e riscritta arriva sempre dopo la sua eliminazione.
-- - Un limite complessivo di righe per risposta (2.000, al massimo 5.000): il telefono richiama finché `altro`.
-- - Le letture dirette delle tabelle restano: le usano le app non ancora aggiornate.
--
-- Cursori (`p_cursori`, uno per tabella, per nome):
--   assente o null                     → tutte le righe (primo giro);
--   {"dal": "<istante>"}               → le righe con aggiornato_il >= istante (inizio di un giro, con il margine);
--   {"aggiornato_il": …, <chiave>: …}  → le righe dopo quella (pagina seguente: è il cursore restituito).
-- `p_eliminazione`: l'id dell'ultima eliminazione già applicata; null = primo giro (nessuna eliminazione,
-- si dice solo fin dove arriva il registro, in `ultima_eliminazione`).
--
-- Risposta: {"tabelle": {"<nome>": {"righe": […], "cursore": {…}}}, "eliminazioni": […],
--            "ultima_eliminazione": <id>, "altro": <ci sono altre righe da chiedere>}
-- (in "tabelle" solo quelle con righe nuove).

-- Indici (aggiornato_il, chiave): le tabelle senza novità costano pochissimo e le pagine partono dal punto giusto.
-- Quelli su solo `aggiornato_il` diventano inutili (il nuovo indice comincia con la stessa colonna).
create index atleti_cambiamenti on public.atleti (aggiornato_il, id);
create index gare_cambiamenti on public.gare (aggiornato_il, codice);
drop index public.gare_aggiornato_il;
create index inviti_cambiamenti on public.inviti (aggiornato_il, gara_codice);
drop index public.inviti_aggiornato_il;
create index partecipazioni_cambiamenti on public.partecipazioni (aggiornato_il, atleta_id, gara_codice, divisione);
drop index public.partecipazioni_aggiornato_il;
create index classifiche_cambiamenti on public.classifiche (aggiornato_il, gara_codice, categoria, ordine);
drop index public.classifiche_aggiornato_il;
create index allenatori_atleti_cambiamenti on public.allenatori_atleti (aggiornato_il, allenatore_id, atleta_id);
create index allenamento_giorni_cambiamenti on public.allenamento_giorni (aggiornato_il, atleta_id, giorno);
create index simulazioni_cambiamenti on public.simulazioni (aggiornato_il, id);
create index sondaggi_cambiamenti on public.sondaggi (aggiornato_il, gara_codice);
create index risposte_sondaggio_cambiamenti on public.risposte_sondaggio (aggiornato_il, gara_codice, atleta_id);

create function public.cambiamenti(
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
    {"nome": "risposte_sondaggio", "chiave": ["gara_codice", "atleta_id"]}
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

comment on function public.cambiamenti(jsonb, bigint, integer) is
  'Le novità di tutte le tabelle del telefono e le eliminazioni, in una risposta, a pagine per chiave. Con i permessi di chi chiama.';

revoke all on function public.cambiamenti(jsonb, bigint, integer) from public, anon;
grant execute on function public.cambiamenti(jsonb, bigint, integer) to authenticated;
