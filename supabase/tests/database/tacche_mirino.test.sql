-- Test delle tacche del mirino (pgTAP): private, le scrive solo l'atleta, vince la modifica più recente.
-- Dati inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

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
-- Bruno è allenatore e segue Carla.
insert into public.allenatori_atleti (allenatore_id, atleta_id) values
  ('10000000-0000-0000-0000-0000000000b9', '10000000-0000-0000-0000-0000000000c9');

-- Carla salva le sue tacche ---------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}';

select is(
  (select valore from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 4.25, '', false, '2027-03-01 10:00+00')),
  4.25, 'un atleta salva la sua tacca'
);
select is((select count(*)::int from public.tacche_mirino), 1, 'e la rilegge');

-- Vince la modifica più recente ------------------------------------------------------------------------------
select is(
  (select valore from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 9, '', false, '2027-03-01 09:00+00')),
  4.25, 'una modifica più vecchia non sovrascrive: resta quella del server'
);
select is(
  (select valore from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 9, '', false, '2027-03-01 10:00+00')),
  4.25, 'a parità di ora resta quella del server'
);
select is(
  (select (r.valore, r.nota)::text from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 4.3, 'vento', false, '2027-03-01 11:00+00') r),
  '(4.30,vento)', 'una modifica più recente vince'
);
select is(
  (select eliminata from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 4.3, 'vento', true, '2027-03-01 12:00+00')),
  true, 'una tacca tolta resta come riga eliminata'
);

-- Tacche calcolate ("Calcola mirini") --------------------------------------------------------------------------
select is(
  (select calcolata from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 4.4, '', false, '2027-03-01 13:00+00')),
  false, 'la versione a 8 parametri (app vecchie) salva una tacca scritta a mano'
);
select is(
  (select (r.valore, r.calcolata)::text from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 9, '', false, true, '2027-03-01 14:00+00') r),
  '(4.40,f)', 'una tacca calcolata, anche se più recente, non sovrascrive una scritta a mano'
);
select is(
  (select (r.valore, r.calcolata)::text from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 4.4, '', true, false, '2027-03-01 15:00+00') r),
  '(4.40,f)', 'la tacca scritta a mano si toglie come sempre');
select is(
  (select (r.valore, r.calcolata)::text from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 5.5, '', false, true, '2027-03-01 16:00+00') r),
  '(5.50,t)', 'una tacca calcolata prende il posto di una tolta, ed è segnata calcolata'
);
select is(
  (select calcolata from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 9, '', false, true, '2027-03-01 15:30+00')),
  true, 'una modifica più vecchia non cambia una calcolata'
);
select is(
  (select (r.valore, r.calcolata)::text from public.salva_tacca_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 5.6, '', false, '2027-03-01 17:00+00') r),
  '(5.60,f)', 'una calcolata modificata a mano diventa scritta a mano'
);

-- La posizione del mirino -----------------------------------------------------------------------------------
select is(
  (select posizione from public.salva_posizione_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 7, '2027-03-01 10:00+00')),
  7, 'un atleta salva la posizione del mirino'
);
select is(
  (select posizione from public.salva_posizione_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 3, '2027-03-01 09:00+00')),
  7, 'anche qui una modifica più vecchia non sovrascrive'
);
select is(
  (select posizione from public.salva_posizione_mirino(
    '10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 5, '2027-03-01 11:00+00')),
  5, 'e una più recente vince'
);
reset role;

select cmp_ok(
  (select aggiornato_il from public.tacche_mirino), '>', '2020-01-01'::timestamptz,
  'ogni salvataggio lascia la data del server per la sincronizzazione'
);

-- Limiti ----------------------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}';
select throws_ok(
  $$ select public.salva_posizione_mirino('10000000-0000-0000-0000-0000000000c9', 'OL', 'indoor', 13, now()) $$,
  '23514', null, 'la posizione del mirino arriva a 12'
);
select throws_ok(
  $$ select public.salva_tacca_mirino('10000000-0000-0000-0000-0000000000c9', 'XX', 'indoor', 18, 3, '', false, now()) $$,
  '23514', null, 'l''arco deve essere uno dei codici ammessi'
);
select throws_ok(
  $$ select public.salva_tacca_mirino('10000000-0000-0000-0000-0000000000c9', 'OL', 'campagna', 20, 1000, '', false, now()) $$,
  '22003', null, 'il valore della tacca è di tre cifre intere e due decimali al massimo'
);
reset role;

-- Privacy: chi non è l'atleta né il suo allenatore non vede e non scrive ------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d9", "role": "authenticated"}';
select is((select count(*)::int from public.tacche_mirino), 0, 'un altro atleta non vede le tacche');
select is((select count(*)::int from public.posizioni_mirino), 0, 'né le posizioni del mirino');
select throws_ok(
  $$ select public.salva_tacca_mirino('10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 1, '', false, '2030-01-01') $$,
  '42501', null, 'e non scrive nelle tacche di un altro'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a9", "role": "authenticated"}';
select is((select count(*)::int from public.tacche_mirino), 0, 'nemmeno l''amministratore le vede');
reset role;

-- L'allenatore che lo segue le legge ma non le scrive -------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b9", "role": "authenticated"}';
select is((select count(*)::int from public.tacche_mirino), 1, 'l''allenatore che segue l''atleta legge le tacche');
select is((select count(*)::int from public.posizioni_mirino), 1, 'e le posizioni del mirino');
select throws_ok(
  $$ select public.salva_tacca_mirino('10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 70, 1, '', false, '2030-01-01') $$,
  '42501', null, 'ma non scrive le tacche'
);
select throws_ok(
  $$ select public.salva_posizione_mirino('10000000-0000-0000-0000-0000000000c9', 'OL', 'outdoor', 1, '2030-01-01') $$,
  '42501', null, 'né le posizioni del mirino'
);
reset role;

-- Nessuna scrittura diretta ----------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c9", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.tacche_mirino (atleta_id, divisione, disciplina, distanza, valore, modificato_il)
     values ('10000000-0000-0000-0000-0000000000c9', 'OL', 'indoor', 18, 3, now()) $$,
  '42501', null, 'nessuna scrittura diretta nella tabella'
);
reset role;

set local role anon;
select throws_ok(
  $$ select count(*) from public.tacche_mirino $$,
  '42501', null, 'senza accesso non si legge niente'
);
reset role;

-- Eliminare l'atleta toglie anche le sue tacche e lascia la traccia per i telefoni ----------------------------
set local role service_role;
delete from public.atleti where id = '10000000-0000-0000-0000-0000000000c9';
select is(
  (select count(*)::int from public.tacche_mirino) + (select count(*)::int from public.posizioni_mirino), 0,
  'eliminato l''atleta, spariscono le sue tacche e posizioni'
);
select is(
  (select chiave from public.eliminazioni where tabella = 'tacche_mirino'),
  '{"atleta_id": "10000000-0000-0000-0000-0000000000c9", "divisione": "OL", "disciplina": "outdoor", "distanza": 70}'::jsonb,
  'e i telefoni lo sanno dal registro delle eliminazioni'
);
reset role;

select * from finish();
rollback;
