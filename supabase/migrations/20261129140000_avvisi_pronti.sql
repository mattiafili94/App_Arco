-- PR 4 delle ottimizzazioni (29/11/2026): notifiche solo quando c'è qualcosa da mandare.
--
-- Tra un giro e l'altro il Worker del controllo automatico chiede ogni minuto `avvisi_pronti()` (con la chiave
-- pubblica) e chiama la funzione `aggiorna-fitarco` con {"azione":"notifiche"} solo se la risposta è sì.
-- Le regole sono le stesse di `_shared/aggiornamento/notifiche.ts`:
-- - inviti e sondaggi partono subito; anche quelli da ripetere (consegna fallita) o scaduti (la funzione li chiude);
-- - il programma dell'allenatore parte 10 minuti dopo l'ultima modifica (ATTESA_AVVISO_PROGRAMMA_MS).
-- Dice solo sì o no: nessun dato delle code esce dal database.

create function public.avvisi_pronti() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.notifiche where inviata_il is null)
    or exists (select 1 from public.avvisi_sondaggio where inviato_il is null)
    or exists (
      select 1 from public.avvisi_programma
      where inviato_il is null and ultima_modifica_il <= now() - interval '10 minutes'
    );
$$;

revoke all on function public.avvisi_pronti() from public;
grant execute on function public.avvisi_pronti() to anon, authenticated, service_role;
