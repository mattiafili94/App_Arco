-- Test del contafrecce dell'orologio (pgTAP): sessioni senza doppioni, vince la più recente, privacy, revoca,
-- sincronizzazione. Dati e segreti inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a9', 'amministratore9@test.invalid'),
  ('00000000-0000-0000-0000-0000000000b9', 'allenatore9@test.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'atleta9@test.invalid'),
  ('00000000-0000-0000-0000-0000000000d9', 'altro9@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id, allenatore) values
  ('10000000-0000-0000-0000-0000000000a9', '900901', 'Anna', 'Prova', 'amministratore', '00000000-0000-0000-0000-0000000000a9', false),
  ('10000000-0000-0000-0000-0000000000b9', '900902', 'Bruno', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000b9', true),
  ('10000000-0000-0000-0000-0000000000c9', '900903', 'Carla', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000c9', false),
  ('10000000-0000-0000-0000-0000000000d9', '900904', 'Dario', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000d9', false);
insert into public.allenatori_atleti (allenatore_id, atleta_id) values
  ('10000000-0000-0000-0000-0000000000b9', '10000000-0000-0000-0000-0000000000c9');

-- Gli orologi di Carla e di Dario, già collegati.
insert into public.orologi (atleta_id, impronta, nome, piattaforma, collegato_il) values
  ('10000000-0000-0000-0000-0000000000c9', encode(sha256(convert_to('segreto-carla', 'UTF8')), 'hex'), 'Instinct', 'garmin', now()),
  ('10000000-0000-0000-0000-0000000000d9', encode(sha256(convert_to('segreto-dario', 'UTF8')), 'hex'), 'Instinct', 'garmin', now());

-- Una sessione come la manda l'orologio.
create function pg_temp.sessione(
  p_id text, p_frecce integer, p_ora text, p_arco text default 'OL', p_eliminata boolean default false
) returns jsonb language sql as
$$
  select jsonb_build_array(jsonb_build_object(
    'id', p_id, 'giorno', '2025-03-01', 'frecce', p_frecce, 'arco', p_arco,
    'iniziata_il', '2025-03-01T10:00:00Z', 'modificato_il', p_ora, 'eliminata', p_eliminata))
$$;

-- Chi non può scrivere --------------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-sbagliato', '[]') $$,
  '42501', null, 'con un segreto sbagliato non si manda niente'
);
select throws_ok($$ select count(*) from public.sessioni_frecce $$, '42501', null, 'l''orologio non legge la tabella');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}';
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-carla', '[]') $$,
  '42501', null, 'la funzione è solo per gli orologi'
);
select throws_ok(
  $$ insert into public.sessioni_frecce (id, atleta_id, giorno, frecce, arco, iniziata_il, modificato_il)
     values (gen_random_uuid(), '10000000-0000-0000-0000-0000000000c9', '2025-03-01', 1, 'OL', now(), now()) $$,
  '42501', null, 'il telefono non scrive le sessioni'
);
select throws_ok($$ delete from public.sessioni_frecce $$, '42501', null, 'e non le cancella');
reset role;

-- Invio, doppioni e "vince la più recente" -------------------------------------------------------------------------
set local role anon;
select is(
  public.orologio_invia_sessioni('segreto-carla',
    pg_temp.sessione('30000000-0000-0000-0000-000000000001', 40, '2025-03-01T10:10:00Z')),
  '{"accettate": ["30000000-0000-0000-0000-000000000001"], "rifiutate": []}'::jsonb,
  'la sessione è accettata'
);
select is(
  public.orologio_invia_sessioni('segreto-carla',
    pg_temp.sessione('30000000-0000-0000-0000-000000000001', 40, '2025-03-01T10:10:00Z'))
    -> 'accettate',
  '["30000000-0000-0000-0000-000000000001"]'::jsonb,
  'rimandata, è accettata di nuovo'
);
reset role;
select is((select count(*)::int from public.sessioni_frecce), 1, 'ma resta una riga sola');
select is(
  (select atleta_id::text from public.sessioni_frecce),
  '10000000-0000-0000-0000-0000000000c9', 'è dell''atleta dell''orologio'
);
select isnt(
  (select usato_il from public.orologi where atleta_id = '10000000-0000-0000-0000-0000000000c9'),
  null, 'e si segna quando l''orologio è stato usato'
);

set local role anon;
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('30000000-0000-0000-0000-000000000001', 120, '2025-03-01T11:00:00Z', 'CO'));
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('30000000-0000-0000-0000-000000000001', 7, '2025-03-01T10:30:00Z'));
reset role;
select is(
  (select frecce || '|' || arco from public.sessioni_frecce), '120|CO',
  'la modifica più recente vince, quella vecchia arrivata dopo no'
);

set local role anon;
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('30000000-0000-0000-0000-000000000001', 120, '2025-03-01T12:00:00Z', 'CO', true));
reset role;
select is((select eliminata from public.sessioni_frecce), true, 'una sessione annullata resta, segnata eliminata');

-- Richieste non valide ----------------------------------------------------------------------------------------------
set local role anon;
select is(
  public.orologio_invia_sessioni('segreto-carla', jsonb_build_array(jsonb_build_object(
    'id', '30000000-0000-0000-0000-000000000002', 'giorno', current_date + 3, 'frecce', 5, 'arco', 'OL',
    'iniziata_il', now(), 'modificato_il', now()))) -> 'rifiutate' -> 0 ->> 'motivo',
  'data_futura', 'una data nel futuro è rifiutata'
);
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-carla',
       pg_temp.sessione('30000000-0000-0000-0000-000000000003', 2001, '2025-03-01T10:00:00Z')) $$,
  '23514', null, 'più di 2000 frecce: errore'
);
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-carla',
       pg_temp.sessione('30000000-0000-0000-0000-000000000003', -1, '2025-03-01T10:00:00Z')) $$,
  '23514', null, 'meno di zero: errore'
);
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-carla',
       pg_temp.sessione('30000000-0000-0000-0000-000000000003', 5, '2025-03-01T10:00:00Z', 'XX')) $$,
  '23514', null, 'un arco sconosciuto: errore'
);
select is(
  public.orologio_invia_sessioni('segreto-dario',
    pg_temp.sessione('30000000-0000-0000-0000-000000000001', 1, '2025-03-01T13:00:00Z'))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'non_trovata', 'un altro atleta non tocca la sessione di Carla'
);
reset role;
select is((select count(*)::int || '/' || sum(frecce) from public.sessioni_frecce), '1/120', 'e niente è cambiato');

-- Chi legge ---------------------------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}';
select is((select count(*)::int from public.sessioni_frecce), 1, 'l''atleta legge le sue sessioni');
select is(
  jsonb_array_length(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'sessioni_frecce' -> 'righe'), 1,
  'e le riceve con la sincronizzazione'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b9", "role": "authenticated"}';
select is((select count(*)::int from public.sessioni_frecce), 1, 'l''allenatore che la segue le legge');
select is(
  jsonb_array_length(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'sessioni_frecce' -> 'righe'), 1,
  'e le riceve'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d9", "role": "authenticated"}';
select is((select count(*)::int from public.sessioni_frecce), 0, 'un altro atleta non le vede');
select is(
  public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'sessioni_frecce', null, 'e non le riceve'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a9", "role": "authenticated"}';
select is((select count(*)::int from public.sessioni_frecce), 0, 'nemmeno l''amministratore');
reset role;

-- Revoca ------------------------------------------------------------------------------------------------------------
update public.atleti set utente_id = null where id = '10000000-0000-0000-0000-0000000000c9';
set local role anon;
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-carla', '[]') $$,
  '42501', null, 'tolto l''accesso, l''orologio non scrive più'
);
reset role;
update public.atleti set attivo = false where id = '10000000-0000-0000-0000-0000000000d9';
set local role anon;
select throws_ok(
  $$ select public.orologio_invia_sessioni('segreto-dario', '[]') $$,
  '42501', null, 'né quello di un atleta disattivato'
);
reset role;

-- Eliminazioni --------------------------------------------------------------------------------------------------------
delete from public.sessioni_frecce where id = '30000000-0000-0000-0000-000000000001';
select is(
  (select chiave from public.eliminazioni where tabella = 'sessioni_frecce'),
  '{"id": "30000000-0000-0000-0000-000000000001"}'::jsonb,
  'una sessione eliminata finisce nel registro'
);

select * from finish();
rollback;
