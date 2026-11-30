-- Test (pgTAP): `orologio_nuovo_codice` dà il codice dentro un oggetto, con gli stessi controlli di
-- `orologio_nuovo` (l'orologio vero non legge una risposta che è solo una stringa). Segreti inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

create function pg_temp.impronta(p_segreto text) returns text language sql as
$$ select encode(sha256(convert_to(p_segreto, 'UTF8')), 'hex') $$;

set local role anon;
select set_config(
  'prova.risposta', public.orologio_nuovo_codice(pg_temp.impronta('segreto-dina'), 'Instinct', 'garmin')::text, true
);
select is(jsonb_typeof(current_setting('prova.risposta')::jsonb), 'object', 'la risposta è un oggetto');
select ok(
  current_setting('prova.risposta')::jsonb ->> 'codice' ~ '^[2-9A-HJ-NP-Z]{6}$', 'con il codice di 6 caratteri'
);
reset role;
select is(
  (select codice from public.orologi where impronta = pg_temp.impronta('segreto-dina')),
  current_setting('prova.risposta')::jsonb ->> 'codice',
  'è il codice salvato per quell''orologio'
);

set local role authenticated;
select throws_ok(
  $$ select public.orologio_nuovo_codice(repeat('a', 64), 'Instinct', 'garmin') $$,
  '42501', null, 'la chiama solo l''orologio (anon)'
);
reset role;

-- Gli stessi controlli di `orologio_nuovo`.
set local role anon;
select throws_ok(
  $$ select public.orologio_nuovo_codice('non-una-impronta', 'Instinct', 'garmin') $$,
  '23514', null, 'un''impronta sbagliata: no'
);
reset role;
insert into public.orologi (impronta, nome, piattaforma, codice, codice_scade_il)
select pg_temp.impronta('attesa-' || n), 'x', 'garmin', 'ATT' || n, now() + interval '5 minutes'
from generate_series(1, 50) n;
set local role anon;
select throws_ok(
  $$ select public.orologio_nuovo_codice(pg_temp.impronta('segreto-in-piu'), 'Instinct', 'garmin') $$,
  '54000', null, 'oltre 50 in attesa: no'
);
reset role;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d8', 'atleta10c@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id) values
  ('10000000-0000-0000-0000-0000000000d8', '900804', 'Dina', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000d8');
update public.orologi
set atleta_id = '10000000-0000-0000-0000-0000000000d8', codice = null, codice_scade_il = null, collegato_il = now()
where impronta = pg_temp.impronta('segreto-dina');
set local role anon;
select throws_ok(
  $$ select public.orologio_nuovo_codice(pg_temp.impronta('segreto-dina'), 'Instinct', 'garmin') $$,
  '23505', null, 'un orologio già collegato non chiede un altro codice'
);
reset role;

select has_function('public', 'orologio_nuovo', array['text', 'text', 'text'], 'la versione vecchia resta');

select * from finish();
rollback;
