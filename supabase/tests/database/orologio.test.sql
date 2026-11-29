-- Test dell'orologio (pgTAP): collegamento con il codice, frecce singole senza doppioni, un solo padrone, revoca.
-- Dati e segreti inventati. Gli orologi (`anon`) non leggono le tabelle: quello che resta si controlla da fuori.

begin;
create extension if not exists pgtap with schema extensions;

select plan(60);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b8', 'atleta8@test.invalid'),
  ('00000000-0000-0000-0000-0000000000c8', 'atleta8bis@test.invalid');
insert into public.atleti (id, matricola, nome, cognome, ruolo, utente_id) values
  ('10000000-0000-0000-0000-0000000000b8', '900802', 'Bruno', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000b8'),
  ('10000000-0000-0000-0000-0000000000c8', '900803', 'Carla', 'Prova', 'atleta', '00000000-0000-0000-0000-0000000000c8');

-- L'impronta che manda l'orologio: sha256 del segreto.
create function pg_temp.impronta(p_segreto text) returns text language sql as
$$ select encode(sha256(convert_to(p_segreto, 'UTF8')), 'hex') $$;

-- Una simulazione indoor trispot come la manda l'orologio.
create function pg_temp.simulazione(p_id text, p_ora text, p_conclusa boolean default false) returns jsonb language sql as
$$
  select jsonb_build_array(jsonb_build_object(
    'id', p_id, 'giorno', '2025-03-01', 'formato', '18m', 'distanza', null, 'bersaglio', 'trispot',
    'compound', false, 'conclusa', p_conclusa, 'eliminata', false,
    'creata_il', '2025-03-01T10:00:00Z', 'modificato_il', p_ora))
$$;

create function pg_temp.freccia(
  p_id text, p_simulazione text, p_indice integer, p_valore text, p_ora text, p_eliminata boolean default false
) returns jsonb language sql as
$$
  select jsonb_build_object(
    'id', p_id, 'simulazione_id', p_simulazione, 'indice', p_indice, 'valore', p_valore,
    'eliminata', p_eliminata, 'modificato_il', p_ora)
$$;

-- Collegamento -----------------------------------------------------------------------------------------------
set local role anon;
select set_config('prova.codice', public.orologio_nuovo(pg_temp.impronta('segreto-bruno'), 'Instinct', 'garmin'), true);
select ok(
  current_setting('prova.codice') ~ '^[2-9A-HJ-NP-Z]{6}$',
  'il codice ha 6 caratteri, senza 0, 1, I e O'
);
select is(
  public.orologio_stato('segreto-bruno'), '{"collegato": false, "nome_atleta": null}'::jsonb,
  'finché il codice non è scritto, l''orologio non è collegato'
);
select throws_ok(
  $$ select public.orologio_invia('segreto-bruno', '[]', '[]') $$,
  '42501', null, 'e non può mandare niente'
);
select throws_ok($$ select count(*) from public.orologi $$, '42501', null, 'anon non legge gli orologi');
select throws_ok(
  $$ select count(*) from public.frecce_orologio $$, '42501', null, 'né le frecce'
);
select throws_ok(
  $$ select public.conferma_orologio('ABCDEF') $$, '42501', null, 'senza accesso non si conferma un codice'
);
select throws_ok($$ select public.miei_orologi() $$, '42501', null, 'né si elencano gli orologi');
select throws_ok(
  $$ select public.scollega_orologio(gen_random_uuid()) $$, '42501', null, 'né si scollegano'
);
select throws_ok(
  $$ select public.prendi_simulazione(gen_random_uuid()) $$, '42501', null, 'né si prende una simulazione'
);
select throws_ok(
  $$ select * from public.orologio_di('segreto-bruno') $$, '42501', null, 'il controllo del segreto è interno'
);
reset role;

-- Il codice scaduto non vale più.
update public.orologi set codice_scade_il = now() - interval '1 minute';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select throws_ok($$ select count(*) from public.orologi $$, '42501', null, 'nemmeno l''atleta legge la tabella');
select is(public.conferma_orologio(current_setting('prova.codice')), false, 'codice scaduto: no');
reset role;

set local role anon;
select set_config('prova.codice', public.orologio_nuovo(pg_temp.impronta('segreto-bruno'), 'Instinct', 'garmin'), true);
reset role;
select is((select count(*)::int from public.orologi), 1, 'il codice nuovo prende il posto di quello scaduto');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select is(public.conferma_orologio('000000'), false, 'codice sbagliato: no');
select is(
  public.conferma_orologio(' ' || lower(left(current_setting('prova.codice'), 3)) || ' ' || right(current_setting('prova.codice'), 3)),
  true, 'il codice giusto collega, anche in minuscolo e con spazi'
);
select is((select count(*)::int from public.miei_orologi()), 1, 'Bruno vede il suo orologio');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c8", "role": "authenticated"}';
select is(public.conferma_orologio(current_setting('prova.codice')), false, 'codice già usato: no');
select is((select count(*)::int from public.miei_orologi()), 0, 'Carla non vede l''orologio di Bruno');
reset role;
select set_config('prova.orologio', (select id::text from public.orologi), true);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c8", "role": "authenticated"}';
select is(
  public.scollega_orologio(current_setting('prova.orologio')::uuid), false, 'Carla non scollega l''orologio di Bruno'
);
reset role;

set local role anon;
select is(
  public.orologio_stato('segreto-bruno'), '{"collegato": true, "nome_atleta": "Bruno"}'::jsonb,
  'l''orologio sa di essere collegato e a chi'
);
select throws_ok(
  $$ select public.orologio_nuovo(pg_temp.impronta('segreto-bruno'), 'Instinct', 'garmin') $$,
  '23505', null, 'un orologio già collegato non chiede un altro codice'
);
reset role;

-- Al massimo 50 codici in attesa.
insert into public.orologi (impronta, nome, piattaforma, codice, codice_scade_il)
select pg_temp.impronta('attesa-' || n), 'x', 'garmin', 'ATT' || n, now() + interval '5 minutes'
from generate_series(1, 50) n;
set local role anon;
select throws_ok(
  $$ select public.orologio_nuovo(pg_temp.impronta('segreto-carla'), 'Instinct', 'garmin') $$,
  '54000', null, 'oltre 50 in attesa: no'
);
reset role;
update public.orologi set codice_scade_il = now() - interval '1 minute' where atleta_id is null;
set local role anon;
select set_config('prova.codice', public.orologio_nuovo(pg_temp.impronta('segreto-carla'), 'Instinct', 'garmin'), true);
reset role;
select is((select count(*)::int from public.orologi where atleta_id is null), 1, 'i codici scaduti si cancellano');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c8", "role": "authenticated"}';
select is(public.conferma_orologio(current_setting('prova.codice')), true, 'Carla collega il suo');
reset role;

-- Frecce -----------------------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.orologio_invia('segreto-sbagliato', '[]', '[]') $$, '42501', null, 'segreto sbagliato: no'
);
select is(
  public.orologio_invia('segreto-bruno',
    pg_temp.simulazione('20000000-0000-0000-0000-000000000801', '2025-03-01T10:00:00Z'),
    jsonb_build_array(
      pg_temp.freccia('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000801', 0, '10', '2025-03-01T10:01:00Z'),
      pg_temp.freccia('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000801', 1, '9', '2025-03-01T10:02:00Z'))),
  '{"accettate": ["20000000-0000-0000-0000-000000000801"], "rifiutate": []}'::jsonb,
  'l''orologio crea una simulazione con le sue frecce'
);
select public.orologio_invia('segreto-bruno',
  pg_temp.simulazione('20000000-0000-0000-0000-000000000801', '2025-03-01T10:00:00Z'),
  jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000801', 0, '10', '2025-03-01T10:01:00Z'),
    pg_temp.freccia('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000801', 1, '9', '2025-03-01T10:02:00Z')));
reset role;
select results_eq(
  $$ select frecce, padrone, atleta_id from public.simulazioni where id = '20000000-0000-0000-0000-000000000801' $$,
  $$ values ('["10","9"]'::jsonb, 'orologio'::text, '10000000-0000-0000-0000-0000000000b8'::uuid) $$,
  'le frecce sono nella simulazione, che è dell''orologio'
);
select is((select count(*)::int from public.frecce_orologio), 2, 'la stessa freccia due volte è una riga sola');
select ok((select usato_il is not null from public.orologi where id = current_setting('prova.orologio')::uuid), 'si segna quando è stato usato');

set local role anon;
select public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
  pg_temp.freccia('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000801', 0, '8', '2025-03-01T10:05:00Z')));
reset role;
select is(
  (select frecce from public.simulazioni where id = '20000000-0000-0000-0000-000000000801'),
  '["8","9"]'::jsonb, 'una correzione più recente vince, anche senza rimandare la simulazione'
);
set local role anon;
select public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
  pg_temp.freccia('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000801', 0, '7', '2025-03-01T10:03:00Z')));
reset role;
select is(
  (select frecce from public.simulazioni where id = '20000000-0000-0000-0000-000000000801'),
  '["8","9"]'::jsonb, 'una più vecchia no'
);
set local role anon;
select public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
  pg_temp.freccia('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000801', 1, '6', '2025-03-01T10:07:00Z'),
  pg_temp.freccia('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000801', 1, '9', '2025-03-01T10:06:00Z', true)));
reset role;
select is(
  (select frecce from public.simulazioni where id = '20000000-0000-0000-0000-000000000801'),
  '["8","6"]'::jsonb, '"annulla" toglie la freccia e lascia il posto a quella nuova'
);
set local role anon;
select public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
  pg_temp.freccia('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000801', 1, '6', '2025-03-01T10:08:00Z', true)));
reset role;
select is(
  (select frecce from public.simulazioni where id = '20000000-0000-0000-0000-000000000801'),
  '["8"]'::jsonb, 'una freccia annullata sparisce dalla simulazione'
);

set local role anon;
select throws_ok(
  $$ select public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
       pg_temp.freccia('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000801', 1, '5', '2025-03-01T10:09:00Z'))) $$,
  '23514', null, 'un valore che quel bersaglio non ha: errore'
);
select is(
  public.orologio_invia('segreto-bruno',
    pg_temp.simulazione('20000000-0000-0000-0000-000000000802', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SSOF')),
    '[]'),
  '{"accettate": [], "rifiutate": [{"id": "20000000-0000-0000-0000-000000000802", "motivo": "data_futura"}]}'::jsonb,
  'una data troppo avanti: rifiutata'
);
select is(
  public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000899', 0, '10', '2025-03-01T10:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'non_trovata', 'frecce di una simulazione che non esiste: rifiutate'
);
select is(
  public.orologio_invia('segreto-carla', '[]', jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000801', 1, '10', '2025-03-01T11:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'non_trovata', 'l''orologio di un altro atleta non scrive nella simulazione di Bruno'
);
select is(
  public.orologio_invia('segreto-carla',
    pg_temp.simulazione('20000000-0000-0000-0000-000000000803', '2025-03-01T10:00:00Z'),
    jsonb_build_array(
      pg_temp.freccia('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000803', 0, '10', '2025-03-01T11:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'freccia_non_valida', 'né riusa l''id di una freccia di un''altra simulazione'
);
reset role;
select results_eq(
  $$ select id, frecce from public.simulazioni order by id $$,
  $$ values ('20000000-0000-0000-0000-000000000801'::uuid, '["8"]'::jsonb) $$,
  'dopo i rifiuti è tutto com''era'
);

-- Il telefono mentre l'orologio segna ------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select results_eq(
  $$ select frecce, eliminata, padrone from public.salva_simulazione(
       '20000000-0000-0000-0000-000000000801', '10000000-0000-0000-0000-0000000000b8', '2025-03-01',
       '18m', null, 'trispot', '[]', false, true, '2025-03-01 10:00+00', now()) $$,
  $$ values ('["8"]'::jsonb, false, 'orologio'::text) $$,
  'il telefono non cambia una simulazione che l''orologio sta segnando'
);
-- Una simulazione nata sul telefono non si continua sull'orologio.
select is(
  (select padrone from public.salva_simulazione(
    '20000000-0000-0000-0000-000000000804', '10000000-0000-0000-0000-0000000000b8', '2025-03-01',
    '18m', null, 'trispot', '["10"]', false, false, '2025-03-01 10:00+00', '2025-03-01 10:00+00')),
  'telefono', 'quelle del telefono sono del telefono'
);
reset role;
set local role anon;
select is(
  public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000804', 1, '9', '2025-03-01T11:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'presa_dal_telefono', 'l''orologio non scrive nelle simulazioni del telefono'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c8", "role": "authenticated"}';
select throws_ok(
  $$ select public.prendi_simulazione('20000000-0000-0000-0000-000000000801') $$,
  '42501', null, 'Carla non prende la simulazione di Bruno'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select is(
  (select padrone from public.prendi_simulazione('20000000-0000-0000-0000-000000000801')),
  'telefono', '"Continua sul telefono"'
);
select is(
  (select padrone from public.prendi_simulazione('20000000-0000-0000-0000-000000000801')),
  'telefono', 'ripeterlo non cambia niente'
);
reset role;
set local role anon;
select is(
  public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000801', 1, '9', '2025-03-01T11:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'presa_dal_telefono', 'presa dal telefono: l''orologio è rifiutato'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select is(
  (select frecce from public.salva_simulazione(
    '20000000-0000-0000-0000-000000000801', '10000000-0000-0000-0000-0000000000b8', '2025-03-01',
    '18m', null, 'trispot', '["8","10"]', false, false, '2025-03-01 10:00+00', now())),
  '["8","10"]'::jsonb, 'e il telefono ora scrive'
);
reset role;

-- Conclusione ------------------------------------------------------------------------------------------------
set local role anon;
select public.orologio_invia('segreto-bruno',
  pg_temp.simulazione('20000000-0000-0000-0000-000000000805', '2025-03-02T10:00:00Z', true),
  jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000805', 0, '10', '2025-03-02T09:00:00Z')));
reset role;
select results_eq(
  $$ select frecce, conclusa, padrone from public.simulazioni where id = '20000000-0000-0000-0000-000000000805' $$,
  $$ values ('["10"]'::jsonb, true, 'telefono'::text) $$,
  'conclusa dall''orologio: passa al telefono'
);
set local role anon;
select is(
  public.orologio_invia('segreto-bruno',
    pg_temp.simulazione('20000000-0000-0000-0000-000000000805', '2025-03-02T10:00:00Z', true),
    jsonb_build_array(
      pg_temp.freccia('30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000805', 0, '10', '2025-03-02T09:00:00Z')))
    -> 'accettate',
  '["20000000-0000-0000-0000-000000000805"]'::jsonb,
  'rimandare la conclusione (risposta persa) va bene'
);
select is(
  public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000805', 1, '9', '2025-03-02T11:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'conclusa', 'una freccia nuova dopo la fine: rifiutata'
);
select is(
  public.orologio_invia('segreto-bruno', '[]', jsonb_build_array(
    pg_temp.freccia('30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000805', 0, '6', '2025-03-02T11:00:00Z')))
    -> 'rifiutate' -> 0 ->> 'motivo',
  'conclusa', 'anche una correzione'
);
reset role;
-- Dal telefono si corregge: togliendo una freccia torna "non conclusa" e deve restare modificabile.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select is(
  (select frecce from public.salva_simulazione(
    '20000000-0000-0000-0000-000000000805', '10000000-0000-0000-0000-0000000000b8', '2025-03-02',
    '18m', null, 'trispot', '[]', false, false, '2025-03-01 10:00+00', now())),
  '[]'::jsonb, 'conclusa dall''orologio, si corregge dal telefono'
);
reset role;

-- Scollegare e revocare --------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b8", "role": "authenticated"}';
select is(public.scollega_orologio(current_setting('prova.orologio')::uuid), true, 'Bruno scollega il suo orologio');
reset role;
set local role anon;
select throws_ok(
  $$ select public.orologio_invia('segreto-bruno', '[]', '[]') $$, '42501', null, 'scollegato: no'
);
select is(
  public.orologio_stato('segreto-bruno') -> 'collegato', 'false'::jsonb, 'e lo viene a sapere'
);
reset role;

-- Revoca del link personale (`utente_id` a null, come fa `crea-accesso`).
update public.atleti set utente_id = null where id = '10000000-0000-0000-0000-0000000000c8';
select is((select count(*)::int from public.orologi), 0, 'revocato l''accesso, gli orologi si cancellano');
set local role anon;
select throws_ok(
  $$ select public.orologio_invia('segreto-carla', '[]', '[]') $$, '42501', null, 'atleta revocato: no'
);
reset role;

-- Atleta disattivato.
insert into public.orologi (atleta_id, impronta, nome, piattaforma, collegato_il)
values ('10000000-0000-0000-0000-0000000000b8', pg_temp.impronta('segreto-nuovo'), 'Instinct', 'garmin', now());
update public.atleti set cognome = 'Prova due' where id = '10000000-0000-0000-0000-0000000000b8';
select is((select count(*)::int from public.orologi), 1, 'cambiare altro non scollega');
update public.atleti set attivo = false where id = '10000000-0000-0000-0000-0000000000b8';
select is((select count(*)::int from public.orologi), 0, 'atleta non più attivo: orologi cancellati');

-- Eliminata la simulazione, spariscono le sue frecce.
delete from public.simulazioni;
select is((select count(*)::int from public.frecce_orologio), 0, 'le frecce seguono la simulazione');

select * from finish();
rollback;
