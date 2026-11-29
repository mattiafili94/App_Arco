-- PDF dei risultati scaricato solo se è cambiato: il server ricorda `ETag` e `Last-Modified` con cui il
-- sito Fitarco ha servito il PDF, e la volta dopo chiede "è cambiato?" (risposta 304 = nessun download).
alter table public.gare
  add column etag_risultati text,
  add column modificato_risultati text;
