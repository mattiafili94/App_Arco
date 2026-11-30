-- App per l'orologio, PR 10b (docs/piani/orologio/): correggere dall'app le sessioni del contafrecce.
--
-- Una sessione CHIUSA sull'orologio (o di un giorno passato) si può cambiare o eliminare dal telefono; da quel
-- momento è del telefono (`padrone`) e l'orologio non la sovrascrive più. Quelle aperte restano di sola lettura.

alter table public.sessioni_frecce
  add column chiusa boolean not null default false,
  add column padrone text not null default 'orologio' check (padrone in ('orologio', 'telefono'));

comment on column public.sessioni_frecce.chiusa is
  'Chiusa sull''orologio: una volta vera resta vera.';
comment on column public.sessioni_frecce.padrone is
  '`telefono` = corretta dall''app: gli invii dell''orologio non la cambiano più.';

-- Come in 20261129180000_sessioni_frecce.sql, con `chiusa` e `padrone`. La firma non cambia: un orologio non
-- aggiornato non manda `chiusa` e le sue sessioni si correggono dal giorno dopo.
-- Una sessione del telefono è comunque tra le `accettate`, così l'orologio non la rimanda.
create or replace function public.orologio_invia_sessioni(p_segreto text, p_sessioni jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orologio uuid;
  v_atleta uuid;
  v_domani timestamptz := now() + interval '1 day';
  v_sessione record;
  v_accettate jsonb := '[]'::jsonb;
  v_rifiutate jsonb := '[]'::jsonb;
begin
  select o.orologio_id, o.atleta_id into v_orologio, v_atleta from public.orologio_di(p_segreto) o;
  if v_orologio is null then
    raise exception 'Orologio non collegato' using errcode = '42501';
  end if;

  -- Una riga per id (la più recente, se la richiesta la ripete), sempre nello stesso ordine.
  for v_sessione in
    select distinct on (n.id) n.*
    from jsonb_to_recordset(coalesce(p_sessioni, '[]'::jsonb))
      as n(id uuid, giorno date, frecce integer, arco text, iniziata_il timestamptz, modificato_il timestamptz,
           eliminata boolean, chiusa boolean)
    order by n.id, n.modificato_il desc
  loop
    -- Date più avanti di un giorno (orologio con la data sbagliata).
    if v_sessione.giorno > current_date + 1
       or v_sessione.iniziata_il > v_domani
       or v_sessione.modificato_il > v_domani then
      v_rifiutate := v_rifiutate || jsonb_build_object('id', v_sessione.id, 'motivo', 'data_futura');
      continue;
    end if;

    insert into public.sessioni_frecce as x
      (id, atleta_id, giorno, frecce, arco, iniziata_il, modificato_il, eliminata, chiusa)
    values (
      v_sessione.id, v_atleta, v_sessione.giorno, v_sessione.frecce, v_sessione.arco, v_sessione.iniziata_il,
      v_sessione.modificato_il, coalesce(v_sessione.eliminata, false), coalesce(v_sessione.chiusa, false)
    )
    on conflict (id) do update
    set giorno = excluded.giorno,
        frecce = excluded.frecce,
        arco = excluded.arco,
        iniziata_il = excluded.iniziata_il,
        modificato_il = excluded.modificato_il,
        eliminata = excluded.eliminata,
        chiusa = x.chiusa or excluded.chiusa
    where x.atleta_id = excluded.atleta_id
      and x.padrone = 'orologio'
      and x.modificato_il < excluded.modificato_il;

    -- Di un altro atleta: non si è toccata, e non si dice di chi è.
    if exists (
      select 1 from public.sessioni_frecce s where s.id = v_sessione.id and s.atleta_id = v_atleta
    ) then
      v_accettate := v_accettate || to_jsonb(v_sessione.id);
    else
      v_rifiutate := v_rifiutate || jsonb_build_object('id', v_sessione.id, 'motivo', 'non_trovata');
    end if;
  end loop;

  update public.orologi o set usato_il = now() where o.id = v_orologio;
  return jsonb_build_object('accettate', v_accettate, 'rifiutate', v_rifiutate);
end;
$$;

-- La correzione dal telefono: numero di frecce o eliminazione, solo delle proprie sessioni.
-- - Si può se la sessione è chiusa, oppure di un giorno passato (data italiana: dopo mezzanotte il giorno prima è
--   già "passato", come sul telefono).
-- - Vince `modificato_il` più recente.
-- Restituisce la riga che vale adesso (anche quando non si è cambiata: il telefono la tiene com'è); una riga vuota
-- se la sessione non c'è più. La sessione di un altro atleta è un errore, anche per l'allenatore.
create function public.correggi_sessione_frecce(
  p_id uuid,
  p_frecce integer,
  p_eliminata boolean,
  p_modificato_il timestamptz
) returns public.sessioni_frecce
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.sessioni_frecce;
begin
  select * into r from public.sessioni_frecce s where s.id = p_id for update;
  if not found then
    return r;
  end if;
  if not public.allenamento_proprio(r.atleta_id) then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;

  update public.sessioni_frecce s
  set frecce = p_frecce,
      eliminata = p_eliminata,
      modificato_il = p_modificato_il,
      padrone = 'telefono'
  where s.id = p_id
    and (s.chiusa or s.giorno < public.oggi_italia())
    and s.modificato_il < p_modificato_il;

  select * into r from public.sessioni_frecce s where s.id = p_id;
  return r;
end;
$$;

revoke all on function public.correggi_sessione_frecce(uuid, integer, boolean, timestamptz)
  from public, anon, authenticated;
grant execute on function public.correggi_sessione_frecce(uuid, integer, boolean, timestamptz) to authenticated;
