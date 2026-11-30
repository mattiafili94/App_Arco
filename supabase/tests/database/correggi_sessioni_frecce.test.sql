-- Test della correzione dall'app delle sessioni del contafrecce (pgTAP): solo le proprie, solo quelle chiuse o di un
-- giorno passato, vince la più recente, e l'orologio non sovrascrive una correzione. Dati e segreti inventati.

begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000ba', 'allenatore10@test.invalid'),
  ('00000000-0000-0000-0000-0000000000ca', 'atleta10@test.invalid'),
  ('00000000-0000-0000-0000-0000000000da', 'altro10@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id, allenatore) values
  ('10000000-0000-0000-0000-0000000000ba', '901002', 'Bruno', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000ba', true),
  ('10000000-0000-0000-0000-0000000000ca', '901003', 'Carla', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000ca', false),
  ('10000000-0000-0000-0000-0000000000da', '901004', 'Dario', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000da', false);
insert into public.allenatori_atleti (allenatore_id, atleta_id) values
  ('10000000-0000-0000-0000-0000000000ba', '10000000-0000-0000-0000-0000000000ca');
insert into public.orologi (atleta_id, impronta, nome, piattaforma, collegato_il) values
  ('10000000-0000-0000-0000-0000000000ca', encode(sha256(convert_to('segreto-carla', 'UTF8')), 'hex'), 'Instinct', 'garmin', now());

-- La data italiana, come `oggi_italia` (che l'orologio, `anon`, non può chiamare).
create function pg_temp.oggi() returns date language sql stable as
$$ select (now() at time zone 'Europe/Rome')::date $$;

-- Una sessione come la manda l'orologio. `chiusa` null = orologio non aggiornato (il campo manca).
create function pg_temp.sessione(
  p_id text, p_frecce integer, p_ora timestamptz, p_chiusa boolean default null, p_giorno date default pg_temp.oggi()
) returns jsonb language sql as
$$
  select jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
    'id', p_id, 'giorno', p_giorno, 'frecce', p_frecce, 'arco', 'OL',
    'iniziata_il', p_ora, 'modificato_il', p_ora, 'eliminata', false, 'chiusa', p_chiusa)))
$$;

-- Tre sessioni di Carla: aperta di oggi (…01), chiusa di oggi (…02), mai chiusa di tre giorni fa (…03).
set local role anon;
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('31000000-0000-0000-0000-000000000001', 40, now() - interval '3 hours'));
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('31000000-0000-0000-0000-000000000002', 50, now() - interval '2 hours', true));
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('31000000-0000-0000-0000-000000000003', 60, now() - interval '3 days', null, pg_temp.oggi() - 3));
reset role;
select results_eq(
  $$ select chiusa, padrone from public.sessioni_frecce order by id $$,
  $$ values (false, 'orologio'), (true, 'orologio'), (false, 'orologio') $$,
  'il server salva "chiusa"; senza il campo la sessione è aperta'
);

set local role anon;
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('31000000-0000-0000-0000-000000000002', 55, now() - interval '1 hour'));
reset role;
select is(
  (select frecce || '|' || chiusa from public.sessioni_frecce where id = '31000000-0000-0000-0000-000000000002'),
  '55|true', 'una volta chiusa resta chiusa'
);

-- Chi non può ---------------------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000002', 1, false, now()) $$,
  '42501', null, 'senza accesso non si corregge'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000ba", "role": "authenticated"}';
select throws_ok(
  $$ select public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000002', 1, false, now()) $$,
  '42501', null, 'l''allenatore la legge ma non la corregge'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000da", "role": "authenticated"}';
select throws_ok(
  $$ select public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000002', 1, false, now()) $$,
  '42501', null, 'un altro atleta nemmeno'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000ca", "role": "authenticated"}';
select throws_ok(
  $$ update public.sessioni_frecce set frecce = 1 $$,
  '42501', null, 'il telefono non scrive la tabella direttamente'
);

-- Cosa si può correggere ------------------------------------------------------------------------------------------
select is(
  (public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000001', 1, false, now())).frecce,
  40, 'quella aperta di oggi resta com''è'
);
select is(
  (public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000001', 40, true, now())).eliminata,
  false, 'e non si elimina'
);
select is(
  (select padrone from public.sessioni_frecce where id = '31000000-0000-0000-0000-000000000001'),
  'orologio', 'resta dell''orologio'
);
select is(
  (select r.frecce || '|' || r.padrone
   from public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000002', 45, false, now()) r),
  '45|telefono', 'quella chiusa si corregge e diventa del telefono'
);
select is(
  (public.correggi_sessione_frecce(
     '31000000-0000-0000-0000-000000000002', 7, false, now() - interval '10 minutes')).frecce,
  45, 'una correzione più vecchia non vince'
);
select is(
  (public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000003', 60, true, now())).eliminata,
  true, 'una di un giorno passato si elimina anche se non è stata chiusa'
);
select throws_ok(
  $$ select public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000002', 2001, false, now() + interval '1 second') $$,
  '23514', null, 'più di 2000 frecce: errore'
);
select throws_ok(
  $$ select public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000002', -1, false, now() + interval '1 second') $$,
  '23514', null, 'meno di zero: errore'
);
select is(
  (public.correggi_sessione_frecce('31000000-0000-0000-0000-0000000000ff', 1, false, now())).id,
  null, 'una sessione che non c''è: riga vuota'
);
select is(
  (select count(*)::int
   from jsonb_array_elements(public.cambiamenti('{}', null, 2000) -> 'tabelle' -> 'sessioni_frecce' -> 'righe') r
   where r ? 'chiusa' and r ? 'padrone'),
  3, 'la sincronizzazione porta anche "chiusa" e "padrone"'
);
reset role;

-- L'orologio dopo la correzione -------------------------------------------------------------------------------------
set local role anon;
select is(
  public.orologio_invia_sessioni('segreto-carla',
    pg_temp.sessione('31000000-0000-0000-0000-000000000002', 99, now() + interval '1 hour', true)),
  '{"accettate": ["31000000-0000-0000-0000-000000000002"], "rifiutate": []}'::jsonb,
  'il nuovo invio di una sessione corretta è accettato'
);
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('31000000-0000-0000-0000-000000000003', 99, now() + interval '1 hour', true, pg_temp.oggi() - 3));
reset role;
select is(
  (select frecce || '|' || padrone from public.sessioni_frecce where id = '31000000-0000-0000-0000-000000000002'),
  '45|telefono', 'ma non cambia niente'
);
select is(
  (select frecce || '|' || eliminata from public.sessioni_frecce where id = '31000000-0000-0000-0000-000000000003'),
  '60|true', 'e quella eliminata dall''app resta eliminata'
);

-- Quella ancora aperta resta dell'orologio, che la continua.
set local role anon;
select public.orologio_invia_sessioni('segreto-carla',
  pg_temp.sessione('31000000-0000-0000-0000-000000000001', 70, now(), true));
reset role;
select is(
  (select frecce || '|' || chiusa from public.sessioni_frecce where id = '31000000-0000-0000-0000-000000000001'),
  '70|true', 'la sessione aperta si aggiorna e si chiude'
);

-- Un atleta disattivato non corregge più.
update public.atleti set attivo = false where id = '10000000-0000-0000-0000-0000000000ca';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000ca", "role": "authenticated"}';
select throws_ok(
  $$ select public.correggi_sessione_frecce('31000000-0000-0000-0000-000000000001', 1, false, now()) $$,
  '42501', null, 'un atleta disattivato non corregge'
);
reset role;
select throws_ok(
  $$ update public.sessioni_frecce set padrone = 'altro' $$,
  '23514', null, 'il padrone è solo orologio o telefono'
);
select is((select count(*)::int from public.sessioni_frecce), 3, 'le sessioni restano separate');

select * from finish();
rollback;
