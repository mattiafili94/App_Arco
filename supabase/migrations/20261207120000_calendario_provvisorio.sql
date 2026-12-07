-- Calendario provvisorio dell'anno prossimo (Mattia, 7/12/2026): da dicembre si salva anche se Fitarco lo chiama
-- ancora "provvisorio", con le gare dal codice temporaneo ("tmp11564"). Quando una gara riceve il codice vero, la
-- lettura successiva toglie quella temporanea (inviti, classifiche e sondaggi se ne vanno con lei: `on delete
-- cascade`; il registro `eliminazioni` lo dice ai telefoni).
alter table public.gare drop constraint gare_codice_check;
alter table public.gare
  add constraint gare_codice_check check (codice ~ '^[A-Z][0-9]{7}$' or codice ~ '^tmp[0-9]+$');
