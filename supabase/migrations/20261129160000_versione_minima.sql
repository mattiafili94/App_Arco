-- Pulizia (PR 5, Mattia 29/11/2026): la versione minima dell'app.
--
-- Serve a togliere, più avanti, le versioni vecchie delle funzioni del database tenute per le app non
-- aggiornate: prima si alza `versione_minima`, e le app più vecchie si aggiornano da sole alla prima
-- sincronizzazione (service worker + ricarica); solo dopo qualche settimana si tolgono le funzioni vecchie.
--
-- Per alzarla (amministratore, dal pannello SQL o con `db query`):
--   update public.configurazione set valore = '0.2.0' where chiave = 'versione_minima';
-- Il confronto è sui numeri "x.y.z" (la versione dell'app è in `apps/web/package.json`).
--
-- La risposta di `cambiamenti` ha una chiave in più, `versione_minima`: le app vecchie la ignorano.
-- Per non copiare la funzione intera, la vecchia diventa `cambiamenti_dati` (interna) e la nuova `cambiamenti`
-- la chiama e aggiunge la versione. Resta `security invoker`: valgono i permessi di chi chiama.

create table public.configurazione (
  chiave text primary key,
  valore text not null
);
comment on table public.configurazione is 'Valori di configurazione letti dall''app (es. versione_minima). Si scrivono solo dall''amministrazione del database.';

alter table public.configurazione enable row level security;
create policy "i membri leggono la configurazione" on public.configurazione
  for select to authenticated using (true);
revoke all on public.configurazione from public, anon, authenticated;
grant select on public.configurazione to authenticated;

insert into public.configurazione (chiave, valore) values ('versione_minima', '0.0.0');

alter function public.cambiamenti(jsonb, bigint, integer) rename to cambiamenti_dati;
comment on function public.cambiamenti_dati(jsonb, bigint, integer) is
  'Interna: le novità delle tabelle. La chiama `cambiamenti`, che aggiunge la versione minima dell''app.';

create function public.cambiamenti(
  p_cursori jsonb default '{}',
  p_eliminazione bigint default null,
  p_limite integer default 2000
) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select public.cambiamenti_dati(p_cursori, p_eliminazione, p_limite)
    || jsonb_build_object(
      'versione_minima',
      coalesce((select c.valore from public.configurazione c where c.chiave = 'versione_minima'), '0.0.0')
    );
$$;

comment on function public.cambiamenti(jsonb, bigint, integer) is
  'Le novità di tutte le tabelle del telefono e le eliminazioni, in una risposta, a pagine per chiave, più la versione minima dell''app. Con i permessi di chi chiama.';

revoke all on function public.cambiamenti(jsonb, bigint, integer) from public, anon;
grant execute on function public.cambiamenti(jsonb, bigint, integer) to authenticated;
