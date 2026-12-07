-- Tacche del mirino calcolate ("Calcola mirini", campagna): quelle che l'app ha calcolato dalle tacche scritte a mano
-- (almeno a 10, 30 e 60 m) si distinguono da quelle che l'atleta ha scritto.
--
-- - Colonna `calcolata` (di base falsa: le tacche che ci sono già sono tutte scritte a mano).
-- - `salva_tacca_mirino` con `p_calcolata` (9 parametri). La versione a 8 parametri resta per le app non ancora
--   aggiornate e salva sempre `false`: una tacca modificata a mano diventa scritta a mano.
-- - Una tacca calcolata non sovrascrive MAI una scritta a mano (e non eliminata), nemmeno se arriva da un telefono
--   che non la conosceva ancora: resta quella scritta e la funzione restituisce quella.

alter table public.tacche_mirino
  add column calcolata boolean not null default false;

comment on column public.tacche_mirino.calcolata is
  'Vera = calcolata da "Calcola mirini" (non scritta dall''atleta). Modificarla a mano la rende falsa.';

-- La versione nuova ------------------------------------------------------------------------------------------------
create function public.salva_tacca_mirino(
  p_atleta uuid,
  p_divisione text,
  p_disciplina text,
  p_distanza integer,
  p_valore numeric,
  p_nota text,
  p_eliminata boolean,
  p_calcolata boolean,
  p_modificato_il timestamptz
) returns public.tacche_mirino
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.tacche_mirino;
begin
  if not public.allenamento_proprio(p_atleta) then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;

  insert into public.tacche_mirino
    (atleta_id, divisione, disciplina, distanza, valore, nota, eliminata, calcolata, modificato_il)
  values
    (p_atleta, p_divisione, p_disciplina, p_distanza, p_valore, coalesce(p_nota, ''),
     coalesce(p_eliminata, false), coalesce(p_calcolata, false), p_modificato_il)
  on conflict (atleta_id, divisione, disciplina, distanza) do update
  set valore = excluded.valore,
      nota = excluded.nota,
      eliminata = excluded.eliminata,
      calcolata = excluded.calcolata,
      modificato_il = excluded.modificato_il
  where public.tacche_mirino.modificato_il < excluded.modificato_il
    -- Una tacca calcolata non prende il posto di una scritta a mano.
    and not (excluded.calcolata and not public.tacche_mirino.calcolata and not public.tacche_mirino.eliminata);

  select * into r from public.tacche_mirino
  where atleta_id = p_atleta and divisione = p_divisione and disciplina = p_disciplina
    and distanza = p_distanza;
  return r;
end;
$$;

revoke all on function public.salva_tacca_mirino(uuid, text, text, integer, numeric, text, boolean, boolean, timestamptz)
  from public, anon;
grant execute on function public.salva_tacca_mirino(uuid, text, text, integer, numeric, text, boolean, boolean, timestamptz)
  to authenticated;

-- La versione vecchia (app non ancora aggiornate) -------------------------------------------------------------------
-- Stessi parametri di prima: salva una tacca scritta a mano (`calcolata` falsa) e restituisce la riga che vale adesso.
create or replace function public.salva_tacca_mirino(
  p_atleta uuid,
  p_divisione text,
  p_disciplina text,
  p_distanza integer,
  p_valore numeric,
  p_nota text,
  p_eliminata boolean,
  p_modificato_il timestamptz
) returns public.tacche_mirino
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.tacche_mirino;
begin
  select * into r from public.salva_tacca_mirino(
    p_atleta, p_divisione, p_disciplina, p_distanza, p_valore, p_nota, p_eliminata, false, p_modificato_il);
  return r;
end;
$$;
