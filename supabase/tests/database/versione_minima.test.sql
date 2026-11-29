-- Test della versione minima dell'app (pgTAP): `cambiamenti` la restituisce, i membri la leggono ma non la scrivono.

begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'amministratore9@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id) values
  ('10000000-0000-0000-0000-0000000000a9', '900901', 'Anna', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000a9');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated"}', true);

select is(
  public.cambiamenti('{}', null, 2000) ->> 'versione_minima',
  '0.0.0',
  'di base la versione minima è 0.0.0 (nessun obbligo)'
);

select ok(
  (public.cambiamenti('{}', null, 2000) -> 'tabelle') is not null
    and (public.cambiamenti('{}', null, 2000) ->> 'altro') = 'false',
  'il resto della risposta è quello di sempre'
);

select is(
  (select valore from public.configurazione where chiave = 'versione_minima'),
  '0.0.0',
  'i membri leggono la configurazione'
);

select throws_ok(
  $$ update public.configurazione set valore = '9.9.9' where chiave = 'versione_minima' $$,
  '42501',
  null,
  'i membri non possono scriverla'
);

select throws_ok(
  $$ insert into public.configurazione (chiave, valore) values ('altro', 'x') $$,
  '42501',
  null,
  'nemmeno aggiungere valori'
);

select * from finish();
rollback;
