-- Test di avvisi_pronti() (pgTAP): il Worker chiama la funzione delle notifiche solo se c'è qualcosa da mandare.
-- Dati inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- Si parte da code vuote (la transazione si annulla alla fine).
delete from public.notifiche;
delete from public.avvisi_sondaggio;
delete from public.avvisi_programma;
delete from public.avvisi_sistema;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b9', 'allenatore9@test.invalid'),
  ('00000000-0000-0000-0000-0000000000c9', 'atleta9@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id, allenatore) values
  ('10000000-0000-0000-0000-0000000000b9', '900902', 'Bruno', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000b9', true),
  ('10000000-0000-0000-0000-0000000000c9', '900903', 'Carla', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000c9', false);
insert into public.gare (codice, dal, al, calendario, localita, tipologia, stato, ha_invito) values
  ('R0000901', '2099-03-10', '2099-03-10', 'Interregionale', 'Gubbio (PG)', '18 m', 'invito', true);

-- Code vuote: niente da fare ---------------------------------------------------------------------------------
select is(public.avvisi_pronti(), false, 'con le code vuote non c''è niente da mandare');

-- Le notifiche già mandate non contano ------------------------------------------------------------------------
insert into public.notifiche (gara_codice, titolo, testo, inviata_il)
  values ('R0000901', 'Nuovo invito', 'prova', now());
select is(public.avvisi_pronti(), false, 'una notifica già mandata non conta');

-- Un invito in coda (o da ripetere: resta in coda finché non parte) ------------------------------------------
update public.notifiche set inviata_il = null;
select is(public.avvisi_pronti(), true, 'un invito in coda (anche da ripetere) è pronto');
-- Anche vecchio di più di 2 giorni: la funzione lo deve chiudere.
update public.notifiche set creata_il = now() - interval '3 days';
select is(public.avvisi_pronti(), true, 'un invito scaduto è pronto (la funzione lo chiude)');
update public.notifiche set inviata_il = now();

-- Sondaggi: subito, sia "aperto" sia "risposte" ---------------------------------------------------------------
insert into public.avvisi_sondaggio (gara_codice, tipo) values ('R0000901', 'aperto');
select is(public.avvisi_pronti(), true, 'un sondaggio appena aperto è pronto subito');
update public.avvisi_sondaggio set inviato_il = now();
select is(public.avvisi_pronti(), false, 'un avviso del sondaggio già mandato non conta');
insert into public.avvisi_sondaggio (gara_codice, tipo, risposte) values ('R0000901', 'risposte', 2);
select is(public.avvisi_pronti(), true, 'le risposte nuove sono pronte subito');
update public.avvisi_sondaggio set inviato_il = now();

-- Avvisi del server: subito -------------------------------------------------------------------------------------
insert into public.avvisi_sistema (tipo, chiave, titolo, testo) values ('blocco', '2099-03-10T08:00:00Z', 'Fitarco ha bloccato le letture', 'prova');
select is(public.avvisi_pronti(), true, 'un avviso del server in coda è pronto subito');
update public.avvisi_sistema set inviato_il = now();
select is(public.avvisi_pronti(), false, 'un avviso del server già mandato non conta');

-- Programma: solo 10 minuti dopo l'ultima modifica ------------------------------------------------------------
insert into public.avvisi_programma (atleta_id, allenatore_id, settimana, ultima_modifica_il) values
  ('10000000-0000-0000-0000-0000000000c9', '10000000-0000-0000-0000-0000000000b9', '2099-03-09',
   now() - interval '9 minutes');
select is(public.avvisi_pronti(), false, 'programma cambiato 9 minuti fa: non ancora');
update public.avvisi_programma set ultima_modifica_il = now() - interval '10 minutes';
select is(public.avvisi_pronti(), true, 'programma cambiato 10 minuti fa: pronto');
update public.avvisi_programma set inviato_il = now();
select is(public.avvisi_pronti(), false, 'un avviso del programma già mandato non conta');

-- Chi la può chiamare: il Worker con la chiave pubblica (anon); dice solo sì o no ------------------------------
select ok(has_function_privilege('anon', 'public.avvisi_pronti()', 'execute'),
  'il Worker (chiave pubblica) può chiederlo');
set local role anon;
select is(public.avvisi_pronti(), false, 'e la risposta arriva anche senza poter leggere le code');
reset role;

select * from finish();
rollback;
