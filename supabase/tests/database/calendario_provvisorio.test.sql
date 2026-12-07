-- Codici delle gare (pgTAP): definitivi e, per il calendario provvisorio dell'anno prossimo, temporanei. Dati inventati.
begin;
create extension if not exists pgtap with schema extensions;

select plan(3);

select lives_ok(
  $$ insert into public.gare (codice, dal, al, calendario, localita, tipologia, stato)
     values ('R2711001', '2099-01-10', '2099-01-10', 'Interregionale', 'Gubbio (PG)', '18 m', 'in-calendario') $$,
  'un codice definitivo si salva'
);
select lives_ok(
  $$ insert into public.gare (codice, dal, al, calendario, localita, tipologia, stato)
     values ('tmp11564', '2099-02-07', '2099-02-07', 'Interregionale', 'Gubbio (PG)', '18 m', 'in-calendario') $$,
  'un codice temporaneo del calendario provvisorio si salva'
);
select throws_ok(
  $$ insert into public.gare (codice, dal, al, calendario, localita, tipologia, stato)
     values ('prova', '2099-02-07', '2099-02-07', 'Interregionale', 'Gubbio (PG)', '18 m', 'in-calendario') $$,
  '23514', null, 'un codice diverso si rifiuta'
);

select * from finish();
rollback;
