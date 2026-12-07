-- Scheda B di dicembre: gli avvisi del server all'amministratore (Mattia, 7/12/2026).
--
-- Quando il server ha un problema (Fitarco blocca le letture, una lettura dà dati strani e non viene salvata, una
-- lettura fallisce più volte di fila) il giro mette in coda un avviso (`avvisi_sistema`). Il server lo manda al giro
-- del controllo automatico, solo ai telefoni degli amministratori con l'avviso acceso (`iscrizioni_push.sistema`).
-- Le tabelle le usa solo il server, come le altre code di avvisi.

-- Quali avvisi riceve ogni telefono: di base acceso (conta solo per gli amministratori: il server manda l'avviso
-- solo a loro, come "risposte ai sondaggi") ------------------------------------------------------------------------
alter table public.iscrizioni_push
  add column sistema boolean not null default true;

-- La versione con tutti gli avvisi. Quelle vecchie (4 e 5 parametri) restano per le app non ancora aggiornate: non
-- toccano `sistema`.
create function public.imposta_avvisi(
  p_endpoint text,
  p_inviti boolean,
  p_programma boolean,
  p_sondaggi boolean,
  p_risposte boolean,
  p_sistema boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.iscrizioni_push
  set inviti = p_inviti, programma = p_programma, sondaggi = p_sondaggi, risposte = p_risposte, sistema = p_sistema
  where endpoint = p_endpoint
    and atleta_id in (select id from public.atleti where utente_id = auth.uid() and attivo);
  return found;
end;
$$;

revoke all on function public.imposta_avvisi(text, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.imposta_avvisi(text, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- La coda degli avvisi del server --------------------------------------------------------------------------------
create table public.avvisi_sistema (
  id bigint generated always as identity primary key,
  -- "blocco": Fitarco non risponde; "anomalia": dati strani non salvati; "errore": lettura fallita più volte di fila.
  tipo text not null check (tipo in ('blocco', 'anomalia', 'errore')),
  -- Cosa l'avviso riguarda: serve a non mandarne due uguali (il blocco: l'istante; gli altri: tipo e chiave della lettura).
  chiave text not null,
  titolo text not null,
  testo text not null,
  creato_il timestamptz not null default now(),
  -- Vuota finché l'avviso non è stato mandato.
  inviato_il timestamptz,
  unique (tipo, chiave)
);

alter table public.avvisi_sistema enable row level security;
revoke all on table public.avvisi_sistema from anon, authenticated;
grant select, insert, update, delete on table public.avvisi_sistema to service_role;

-- Mette in coda un avviso, senza raffiche: se per la stessa cosa ce n'è già uno di meno di 7 giorni (mandato o in
-- attesa) non ne mette un altro. Passati 7 giorni lo stesso problema può avvisare di nuovo. Dice se l'ha messo.
create function public.accoda_avviso_sistema(p_tipo text, p_chiave text, p_titolo text, p_testo text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_righe integer;
begin
  delete from public.avvisi_sistema
  where tipo = p_tipo and chiave = p_chiave and inviato_il is not null and creato_il < now() - interval '7 days';
  insert into public.avvisi_sistema (tipo, chiave, titolo, testo)
  values (p_tipo, p_chiave, p_titolo, p_testo)
  on conflict (tipo, chiave) do nothing;
  get diagnostics v_righe = row_count;
  return v_righe > 0;
end;
$$;

revoke all on function public.accoda_avviso_sistema(text, text, text, text) from public, anon, authenticated;
grant execute on function public.accoda_avviso_sistema(text, text, text, text) to service_role;

-- Il Worker del controllo automatico chiama la funzione delle notifiche solo se c'è qualcosa da mandare: ora anche
-- gli avvisi del server (partono subito; di notte il Worker non chiama e la funzione li tiene in coda).
create or replace function public.avvisi_pronti() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.notifiche where inviata_il is null)
    or exists (select 1 from public.avvisi_sondaggio where inviato_il is null)
    or exists (select 1 from public.avvisi_sistema where inviato_il is null)
    or exists (
      select 1 from public.avvisi_programma
      where inviato_il is null and ultima_modifica_il <= now() - interval '10 minutes'
    );
$$;
