-- App per l'orologio, PR 10c (docs/piani/orologio/): il codice di collegamento dentro un oggetto.
--
-- `orologio_nuovo` risponde con una stringa JSON da sola (`"A7KM2P"`): il simulatore Garmin la accetta, l'orologio
-- vero (tramite Garmin Connect) no. Qui la stessa cosa come `{"codice": "A7KM2P"}`. Controlli e limiti restano
-- quelli di `orologio_nuovo`, che resta per le app non aggiornate.
create function public.orologio_nuovo_codice(p_impronta text, p_nome text, p_piattaforma text) returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select jsonb_build_object('codice', public.orologio_nuovo(p_impronta, p_nome, p_piattaforma));
$$;

revoke all on function public.orologio_nuovo_codice(text, text, text) from public, anon, authenticated;
grant execute on function public.orologio_nuovo_codice(text, text, text) to anon;
