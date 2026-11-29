-- Test della sincronizzazione in una richiesta (pgTAP): `cambiamenti` rispetta i permessi di chi chiama e va a
-- pagine per chiave, senza saltare né ripetere righe. Dati inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a8', 'amministratore8@test.invalid'),
  ('00000000-0000-0000-0000-0000000000b8', 'allenatore8@test.invalid'),
  ('00000000-0000-0000-0000-0000000000c8', 'atleta8@test.invalid'),
  ('00000000-0000-0000-0000-0000000000d8', 'altro8@test.invalid'),
  ('00000000-0000-0000-0000-0000000000e8', 'estraneo8@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id, allenatore) values
  ('10000000-0000-0000-0000-0000000000a8', '900801', 'Anna', 'Prova', 'amministratore', '00000000-0000-0000-0000-0000000000a8', false),
  ('10000000-0000-0000-0000-0000000000b8', '900802', 'Bruno', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000b8', true),
  ('10000000-0000-0000-0000-0000000000c8', '900803', 'Carla', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000c8', false),
  ('10000000-0000-0000-0000-0000000000d8', '900804', 'Dario', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000d8', false);

-- Bruno (allenatore) segue Carla. Carla e Dario hanno allenamento e simulazioni.
insert into public.allenatori_atleti (allenatore_id, atleta_id) values
  ('10000000-0000-0000-0000-0000000000b8', '10000000-0000-0000-0000-0000000000c8');
insert into public.allenamento_giorni (atleta_id, giorno, programma, modificato_il, programma_modificato_il, programma_modificato_da) values
  ('10000000-0000-0000-0000-0000000000c8', '2027-03-01', 'di Carla', now(), now(), '10000000-0000-0000-0000-0000000000c8'),
  ('10000000-0000-0000-0000-0000000000d8', '2027-03-01', 'di Dario', now(), now(), '10000000-0000-0000-0000-0000000000d8');
insert into public.simulazioni (id, atleta_id, giorno, formato, distanza, bersaglio, frecce, creata_il, modificato_il) values
  ('20000000-0000-0000-0000-0000000000c8', '10000000-0000-0000-0000-0000000000c8', '2027-03-01', '18m', null, 'trispot', '["10"]', now(), now()),
  ('20000000-0000-0000-0000-0000000000d8', '10000000-0000-0000-0000-0000000000d8', '2027-03-01', '18m', null, 'trispot', '["9"]', now(), now());

-- Una gara con una classifica di 5 righe salvate insieme: tutte con lo stesso `aggiornato_il`.
insert into public.gare (codice, dal, al, calendario, localita, tipologia, stato) values
  ('R0000801', '2027-01-10', '2027-01-10', 'Interregionale', 'Gubbio (PG)', '18 m', 'omologata');
insert into public.classifiche (gara_codice, categoria, ordine, divisione, classe, esito, nome_completo, cognome, nome,
  societa_codice, societa_nome, totale, conteggi, colonne_conteggi, provvisoria)
select 'R0000801', 'Arco Ricurvo - Senior Maschile', n, 'OL', 'Senior Maschile', n::text, 'ROSSI Mario', 'ROSSI', 'Mario',
  '05001', 'Arcieri del Nord', 600 - n, array[10, 5], array['10', '9'], false
from generate_series(1, 5) n;
insert into public.sondaggi (gara_codice, aperto_da) values ('R0000801', '10000000-0000-0000-0000-0000000000a8');
insert into public.risposte_sondaggio (gara_codice, atleta_id, partecipa, modificato_il) values
  ('R0000801', '10000000-0000-0000-0000-0000000000c8', true, now());

-- Come il telefono: richiama con i cursori ricevuti finché "altro". Restituisce tutte le righe e quante pagine.
create function public.prova_tutte(p_limite integer) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_cursori jsonb := '{}';
  v_eliminazione bigint := null;
  v_risposta jsonb;
  v_righe jsonb := '{}';
  v_tabella text;
  v_pagine integer := 0;
begin
  loop
    v_risposta := public.cambiamenti(v_cursori, v_eliminazione, p_limite);
    v_pagine := v_pagine + 1;
    for v_tabella in select jsonb_object_keys(v_risposta -> 'tabelle') loop
      v_righe := v_righe || jsonb_build_object(v_tabella,
        coalesce(v_righe -> v_tabella, '[]'::jsonb) || (v_risposta -> 'tabelle' -> v_tabella -> 'righe'));
      v_cursori := v_cursori || jsonb_build_object(v_tabella, v_risposta -> 'tabelle' -> v_tabella -> 'cursore');
    end loop;
    v_eliminazione := (v_risposta ->> 'ultima_eliminazione')::bigint;
    exit when not (v_risposta ->> 'altro')::boolean or v_pagine >= 50;
  end loop;
  return jsonb_build_object('righe', v_righe, 'pagine', v_pagine);
end;
$$;
grant execute on function public.prova_tutte(integer) to authenticated;

-- Chi non è membro, o non ha fatto l'accesso ----------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.cambiamenti('{}', null, 2000) $$,
  '42501', null, 'senza accesso la funzione non si può chiamare'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000e8", "role": "authenticated"}';
select is(public.cambiamenti('{}', null, 2000) -> 'tabelle', '{}'::jsonb, 'chi non è membro non riceve niente');
select is((public.cambiamenti('{}', null, 2000) ->> 'ultima_eliminazione')::int, 0, 'nemmeno il registro delle eliminazioni');
reset role;

-- Dario, atleta: vede i dati della compagnia e solo il proprio allenamento ---------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d8", "role": "authenticated"}';
select is(
  (select array_agg(x ->> 'atleta_id') from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'allenamento_giorni' -> 'righe') x),
  array['10000000-0000-0000-0000-0000000000d8'], 'un atleta riceve solo il proprio allenamento'
);
select is(
  (select array_agg(x ->> 'id') from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'simulazioni' -> 'righe') x),
  array['20000000-0000-0000-0000-0000000000d8'], 'e solo le proprie simulazioni'
);
select is(
  public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'allenatori_atleti', null,
  'non riceve chi segue chi, se non lo riguarda'
);
select is(
  jsonb_array_length(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'risposte_sondaggio' -> 'righe'), 1,
  'le risposte ai sondaggi le ricevono tutti i membri'
);
select is(
  jsonb_array_length(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'atleti' -> 'righe'), 4,
  'riceve tutti gli atleti'
);
select is(
  (select count(*)::int from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'atleti' -> 'righe') x
   where x ? 'utente_id' or x ? 'creato_il'),
  0, 'degli atleti non esce mai utente_id (solo le colonne che servono al telefono)'
);
select is(
  (select bool_and(x ? 'ha_accesso') from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'atleti' -> 'righe') x),
  true, 'ma esce ha_accesso'
);
reset role;

-- Carla vede il suo allenamento; Bruno, allenatore, quello di chi segue -----------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c8", "role": "authenticated"}';
select is(
  (select array_agg(x ->> 'atleta_id') from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'allenamento_giorni' -> 'righe') x),
  array['10000000-0000-0000-0000-0000000000c8'], 'l''atleta seguita riceve il proprio allenamento'
);
select is(
  jsonb_array_length(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'allenatori_atleti' -> 'righe'), 1,
  'e sa chi la segue'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select is(
  (select array_agg(x ->> 'atleta_id') from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'allenamento_giorni' -> 'righe') x),
  array['10000000-0000-0000-0000-0000000000c8'], 'l''allenatore riceve l''allenamento di chi segue, non degli altri'
);
select is(
  (select array_agg(x ->> 'id') from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'simulazioni' -> 'righe') x),
  array['20000000-0000-0000-0000-0000000000c8'], 'e le sue simulazioni'
);
reset role;

-- Pagine per chiave ----------------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d8", "role": "authenticated"}';
select cmp_ok((public.prova_tutte(2) ->> 'pagine')::int, '>', 3, 'con un limite piccolo servono più pagine');
select is(
  (select count(distinct x ->> 'ordine')::int || '/' || count(*)::int
   from jsonb_array_elements(public.prova_tutte(2) -> 'righe' -> 'classifiche') x),
  '5/5', 'righe con lo stesso aggiornato_il divise tra più pagine: tutte, nessuna ripetuta'
);
select is(
  jsonb_array_length(public.prova_tutte(2) -> 'righe' -> 'atleti'), 4,
  'a pagine arrivano tutte le righe anche delle altre tabelle'
);
select is(
  (select array_agg((x ->> 'ordine')::int) from jsonb_array_elements(public.cambiamenti(
    jsonb_build_object('classifiche', jsonb_build_object(
      'aggiornato_il', now(), 'gara_codice', 'R0000801', 'categoria', 'Arco Ricurvo - Senior Maschile', 'ordine', 3)),
    null, 2000) -> 'tabelle' -> 'classifiche' -> 'righe') x),
  array[4, 5], 'dopo il cursore arrivano solo le righe seguenti'
);
select is(
  public.cambiamenti(jsonb_build_object('gare', jsonb_build_object('dal', now() + interval '1 day')), null, 2000)
    -> 'tabelle' -> 'gare',
  null, 'con "dal" solo le righe cambiate da quell''istante'
);
select is(
  public.cambiamenti('{}', null, 1) -> 'altro', 'true'::jsonb,
  'oltre il limite la risposta dice che c''è altro'
);
reset role;

-- Eliminazioni: prima delle righe ---------------------------------------------------------------------------------
set local role service_role;
delete from public.classifiche where gara_codice = 'R0000801' and ordine in (4, 5);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d8", "role": "authenticated"}';
select is(
  (select array_agg((x -> 'chiave' ->> 'ordine')::int order by (x ->> 'id')::bigint)
   from jsonb_array_elements(public.cambiamenti('{}', 0, 2000) -> 'eliminazioni') x),
  array[4, 5], 'riceve le eliminazioni dopo quella indicata'
);
select is(
  public.cambiamenti('{}', null, 2000) -> 'eliminazioni', '[]'::jsonb,
  'al primo giro nessuna eliminazione'
);
select is(
  (public.cambiamenti('{}', null, 2000) ->> 'ultima_eliminazione')::bigint,
  (select max(id) from public.eliminazioni),
  'ma sa fin dove arriva il registro'
);
select is(
  (select jsonb_array_length(r -> 'eliminazioni') || '/' || (r -> 'tabelle')::text || '/' || (r ->> 'altro')
   from public.cambiamenti('{}', 0, 1) r),
  '1/{}/true', 'eliminazioni oltre il limite: la risposta ha solo quelle, e "altro"'
);
reset role;

select * from finish();
rollback;
