-- Test degli avvisi del server all'amministratore (pgTAP): la coda è solo del server, niente raffiche, e ogni telefono
-- sceglie se riceverli. Dati inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a8', 'amministratore8@test.invalid'),
  ('00000000-0000-0000-0000-0000000000b8', 'atleta8@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id) values
  ('10000000-0000-0000-0000-0000000000a8', '900801', 'Anna', 'Prova', 'amministratore', '00000000-0000-0000-0000-0000000000a8'),
  ('10000000-0000-0000-0000-0000000000b8', '900802', 'Bruno', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000b8');
insert into public.iscrizioni_push (endpoint, atleta_id, p256dh, auth) values
  ('https://push.example/anna', '10000000-0000-0000-0000-0000000000a8', 'k', 'a'),
  ('https://push.example/bruno', '10000000-0000-0000-0000-0000000000b8', 'k', 'a');

-- Si parte da una coda vuota (la transazione si annulla alla fine).
delete from public.avvisi_sistema;

-- La coda la vede e la scrive solo il server ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a8", "role": "authenticated"}';
select throws_ok(
  $$ select count(*) from public.avvisi_sistema $$,
  '42501', null, 'nemmeno l''amministratore dall''app legge la coda degli avvisi del server'
);
select throws_ok(
  $$ insert into public.avvisi_sistema (tipo, chiave, titolo, testo) values ('blocco', 'x', 't', 't') $$,
  '42501', null, 'e non ci scrive'
);
select throws_ok(
  $$ select public.accoda_avviso_sistema('blocco', 'x', 't', 't') $$,
  '42501', null, 'e non può chiamare la funzione che li mette in coda'
);
reset role;
set local role anon;
select throws_ok(
  $$ select public.accoda_avviso_sistema('blocco', 'x', 't', 't') $$,
  '42501', null, 'chi non è collegato nemmeno'
);
reset role;

-- Il server mette in coda: niente raffiche ----------------------------------------------------------------------
set local role service_role;
select is(
  public.accoda_avviso_sistema('anomalia', 'risultati|R0000801', 'Dati strani', 'Non salvati.'),
  true, 'il server mette in coda un avviso'
);
select is(
  public.accoda_avviso_sistema('anomalia', 'risultati|R0000801', 'Dati strani', 'Non salvati.'),
  false, 'la stessa cosa una seconda volta non ne mette un altro'
);
select is((select count(*)::int from public.avvisi_sistema), 1, 'in coda ce n''è uno solo');
select is(
  public.accoda_avviso_sistema('anomalia', 'risultati|R0000802', 'Dati strani', 'Non salvati.'),
  true, 'un''altra lettura anomala è un altro avviso'
);
-- Già mandato da 3 giorni: ancora silenzio.
update public.avvisi_sistema
set inviato_il = now() - interval '3 days', creato_il = now() - interval '3 days'
where chiave = 'risultati|R0000801';
select is(
  public.accoda_avviso_sistema('anomalia', 'risultati|R0000801', 'Dati strani', 'Non salvati.'),
  false, 'mandato da 3 giorni: non si ripete'
);
-- Mandato da 8 giorni: lo stesso problema avvisa di nuovo.
update public.avvisi_sistema
set inviato_il = now() - interval '8 days', creato_il = now() - interval '8 days'
where chiave = 'risultati|R0000801';
select is(
  public.accoda_avviso_sistema('anomalia', 'risultati|R0000801', 'Dati strani', 'Non salvati.'),
  true, 'mandato da 8 giorni: avvisa di nuovo'
);
select is(
  (select count(*)::int from public.avvisi_sistema where chiave = 'risultati|R0000801' and inviato_il is null),
  1, 'con un solo avviso nuovo in attesa'
);
select throws_ok(
  $$ insert into public.avvisi_sistema (tipo, chiave, titolo, testo) values ('altro', 'x', 't', 't') $$,
  '23514', null, 'il tipo è uno dei tre: blocco, anomalia, errore'
);
reset role;

-- Ogni telefono sceglie se riceverli ----------------------------------------------------------------------------
select is(
  (select sistema from public.iscrizioni_push where endpoint = 'https://push.example/anna'), true,
  'di base l''avviso è acceso'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a8", "role": "authenticated"}';
select is(
  public.imposta_avvisi('https://push.example/anna', true, true, true, true, false), true,
  'l''amministratore spegne gli avvisi del server sul suo telefono'
);
select is(
  public.imposta_avvisi('https://push.example/bruno', true, true, true, true, false), false,
  'ma non tocca il telefono di un altro'
);
reset role;
select is(
  (select string_agg(endpoint || ':' || sistema, ',' order by endpoint) from public.iscrizioni_push),
  'https://push.example/anna:false,https://push.example/bruno:true', 'solo il suo telefono è cambiato'
);

-- La versione vecchia (per le app non aggiornate) non tocca gli avvisi del server ---------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a8", "role": "authenticated"}';
select lives_ok(
  $$ select public.imposta_avvisi('https://push.example/anna', true, true, true, true) $$,
  'un''app non aggiornata sceglie i suoi avvisi con la funzione a 5 parametri'
);
reset role;
select is(
  (select sistema from public.iscrizioni_push where endpoint = 'https://push.example/anna'), false,
  'la funzione a 5 parametri lascia com''è l''avviso del server'
);

select * from finish();
rollback;
