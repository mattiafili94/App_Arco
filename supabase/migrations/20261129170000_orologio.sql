-- App per l'orologio, PR 1 (docs/piani/orologio/): collegamento dell'orologio e frecce singole.
--
-- L'orologio NON ha l'accesso dell'atleta: parla con il database con la chiave pubblica (`anon`) e un suo SEGRETO.
-- Il database tiene solo l'impronta del segreto: sha256 dei byte UTF-8, in esadecimale minuscolo.
--
-- Collegamento: l'orologio manda l'impronta (`orologio_nuovo`) e riceve un codice di 6 caratteri, valido 10 minuti;
-- l'atleta lo scrive nell'app (`conferma_orologio`); l'orologio intanto chiede `orologio_stato`.
--
-- Frecce: l'orologio le manda una per una, ognuna con il suo id (`orologio_invia`). La stessa freccia mandata due
-- volte è una riga sola. Il server ricompone da solo `simulazioni.frecce`.
--
-- Un solo padrone (`simulazioni.padrone`): finché è `orologio` il telefono non può cambiare la simulazione.
-- Passa a `telefono` quando l'orologio la conclude o quando l'atleta la prende (`prendi_simulazione`).

-- Gli orologi --------------------------------------------------------------------------------------------------
create table public.orologi (
  id uuid primary key default gen_random_uuid(),
  -- null finché l'atleta non ha scritto il codice nell'app.
  atleta_id uuid references public.atleti (id) on delete cascade,
  impronta text not null unique check (impronta ~ '^[0-9a-f]{64}$'),
  codice text,
  codice_scade_il timestamptz,
  nome text not null check (char_length(nome) <= 60),
  piattaforma text not null check (piattaforma in ('garmin', 'wearos')),
  collegato_il timestamptz,
  usato_il timestamptz,
  creato_il timestamptz not null default now(),
  -- O è in attesa (ha il codice e la sua scadenza) o è collegato (ha l'atleta e la data).
  constraint orologi_in_attesa_o_collegato check (
    (atleta_id is null and codice is not null and codice_scade_il is not null and collegato_il is null)
    or (atleta_id is not null and codice is null and codice_scade_il is null and collegato_il is not null)
  )
);

comment on table public.orologi is 'Orologi collegati (o in attesa del codice). L''impronta del segreto non esce mai.';

create unique index orologi_codice on public.orologi (codice) where codice is not null;
create index orologi_atleta on public.orologi (atleta_id);

-- Nessuna regola di lettura: si passa solo dalle funzioni qui sotto.
alter table public.orologi enable row level security;
revoke all on table public.orologi from anon, authenticated;
grant select, insert, update, delete on table public.orologi to service_role;

-- Di chi è la simulazione ----------------------------------------------------------------------------------------
alter table public.simulazioni
  add column padrone text not null default 'telefono',
  add constraint simulazioni_padrone check (padrone in ('telefono', 'orologio')),
  -- Conclusa, torna sempre al telefono: così si corregge come le altre.
  add constraint simulazioni_padrone_orologio check (padrone = 'telefono' or not conclusa);

comment on column public.simulazioni.padrone is
  'Chi la sta segnando. Con `orologio` il telefono la vede in sola lettura; conclusa o presa torna `telefono`.';

-- Le frecce mandate dall'orologio (non vanno sul telefono: lì arriva `simulazioni.frecce`) ----------------------
create table public.frecce_orologio (
  -- Generato sull'orologio: la stessa freccia mandata due volte è una riga sola.
  id uuid primary key,
  simulazione_id uuid not null references public.simulazioni (id) on delete cascade,
  indice integer not null check (indice between 0 and 143),
  valore text not null check (char_length(valore) between 1 and 2),
  eliminata boolean not null default false,
  modificato_il timestamptz not null,
  aggiornato_il timestamptz not null default now()
);

comment on table public.frecce_orologio is 'Le frecce una per una come arrivano dall''orologio. "Annulla" = eliminata.';

create index frecce_orologio_simulazione on public.frecce_orologio (simulazione_id);
create unique index frecce_orologio_indice on public.frecce_orologio (simulazione_id, indice) where not eliminata;

create trigger frecce_orologio_data_modifica
before update on public.frecce_orologio
for each row execute function public.aggiorna_data_modifica();

alter table public.frecce_orologio enable row level security;
revoke all on table public.frecce_orologio from anon, authenticated;
grant select, insert, update, delete on table public.frecce_orologio to service_role;

-- Il controllo del segreto (interno) ------------------------------------------------------------------------------
-- L'orologio collegato con quel segreto, solo se l'atleta è attivo e ha un accesso. Nessuna riga altrimenti.
create function public.orologio_di(p_segreto text)
returns table (orologio_id uuid, atleta_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.atleta_id
  from public.orologi o
  join public.atleti a on a.id = o.atleta_id
  where o.impronta = encode(sha256(convert_to(p_segreto, 'UTF8')), 'hex')
    and a.attivo
    and a.utente_id is not null;
$$;

revoke all on function public.orologio_di(text) from public, anon, authenticated;

-- Le funzioni per l'orologio ---------------------------------------------------------------------------------------
-- Un codice nuovo da mostrare. Senza caratteri che si confondono (0/O, 1/I). Vale 10 minuti.
create function public.orologio_nuovo(p_impronta text, p_nome text, p_piattaforma text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- 32 caratteri: ogni byte casuale ne sceglie uno con la stessa probabilità.
  c_alfabeto constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_casuali bytea;
  v_codice text;
begin
  -- Una richiesta alla volta, così il limite di 50 vale davvero.
  perform pg_advisory_xact_lock(hashtext('orologio_nuovo'));
  -- Via i codici scaduti e quello precedente dello stesso orologio.
  delete from public.orologi o
  where o.atleta_id is null and (o.codice_scade_il <= now() or o.impronta = p_impronta);
  if exists (select 1 from public.orologi o where o.impronta = p_impronta) then
    raise exception 'Orologio già collegato' using errcode = '23505';
  end if;
  if (select count(*) from public.orologi o where o.atleta_id is null) >= 50 then
    raise exception 'Troppi collegamenti in attesa: riprova tra qualche minuto' using errcode = '54000';
  end if;

  loop
    -- I primi 6 byte di un uuid casuale sono tutti casuali.
    v_casuali := uuid_send(gen_random_uuid());
    v_codice := '';
    for i in 0..5 loop
      v_codice := v_codice || substr(c_alfabeto, get_byte(v_casuali, i) % 32 + 1, 1);
    end loop;
    exit when not exists (select 1 from public.orologi o where o.codice = v_codice);
  end loop;

  insert into public.orologi (impronta, nome, piattaforma, codice, codice_scade_il)
  values (p_impronta, p_nome, p_piattaforma, v_codice, now() + interval '10 minutes');
  return v_codice;
end;
$$;

revoke all on function public.orologio_nuovo(text, text, text) from public, anon, authenticated;
grant execute on function public.orologio_nuovo(text, text, text) to anon;

-- Sono collegato? E a chi? L'orologio lo chiede mentre aspetta.
create function public.orologio_stato(p_segreto text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('collegato', a.id is not null, 'nome_atleta', a.nome)
  from (select 1) as uno
  left join public.orologio_di(p_segreto) o on true
  left join public.atleti a on a.id = o.atleta_id;
$$;

revoke all on function public.orologio_stato(text) from public, anon, authenticated;
grant execute on function public.orologio_stato(text) to anon;

-- Le simulazioni e le frecce dell'orologio. Tutto ripetibile: rimandare la stessa cosa non cambia niente.
--
-- p_simulazioni: [{"id", "giorno", "formato", "distanza", "bersaglio", "compound", "conclusa", "eliminata",
--                  "creata_il", "modificato_il"}]
-- p_frecce:      [{"id", "simulazione_id", "indice", "valore", "eliminata", "modificato_il"}]
-- Risposta:      {"accettate": [<id simulazione>], "rifiutate": [{"id": <id simulazione>, "motivo": …}]}
-- Motivi: `presa_dal_telefono`, `conclusa`, `data_futura`, `non_trovata`, `freccia_non_valida`.
--
-- - Formato, bersaglio, distanza, giorno e compound si scrivono solo quando la simulazione nasce.
-- - `conclusa` ed `eliminata` si possono solo accendere. `conclusa` va mandata con le ultime frecce (o dopo):
--   da lì la simulazione è del telefono e non si accetta più niente di nuovo.
-- - Un valore non ammesso per quel bersaglio, o troppe frecce, è un errore: non si salva niente della richiesta.
create function public.orologio_invia(p_segreto text, p_simulazioni jsonb, p_frecce jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orologio uuid;
  v_atleta uuid;
  v_domani timestamptz := now() + interval '1 day';
  v_id uuid;
  v_sim jsonb;
  v_frecce jsonb;
  v_freccia record;
  v_riga public.simulazioni;
  v_motivo text;
  v_valori jsonb;
  v_conclusa boolean;
  v_eliminata boolean;
  v_modificato timestamptz;
  v_accettate jsonb := '[]'::jsonb;
  v_rifiutate jsonb := '[]'::jsonb;
begin
  select o.orologio_id, o.atleta_id into v_orologio, v_atleta from public.orologio_di(p_segreto) o;
  if v_orologio is null then
    raise exception 'Orologio non collegato' using errcode = '42501';
  end if;

  -- Una simulazione alla volta: quelle mandate e quelle di cui arrivano solo frecce.
  for v_id in
    select (s.value ->> 'id')::uuid from jsonb_array_elements(coalesce(p_simulazioni, '[]'::jsonb)) s
    union
    select (f.value ->> 'simulazione_id')::uuid from jsonb_array_elements(coalesce(p_frecce, '[]'::jsonb)) f
    order by 1
  loop
    v_motivo := null;
    v_sim := (
      select s.value from jsonb_array_elements(coalesce(p_simulazioni, '[]'::jsonb)) s
      where (s.value ->> 'id')::uuid = v_id
      order by (s.value ->> 'modificato_il')::timestamptz desc
      limit 1
    );
    v_frecce := (
      select coalesce(jsonb_agg(f.value), '[]'::jsonb)
      from jsonb_array_elements(coalesce(p_frecce, '[]'::jsonb)) f
      where (f.value ->> 'simulazione_id')::uuid = v_id
    );

    -- Date più avanti di un giorno (orologio con la data sbagliata).
    if coalesce(
         (v_sim ->> 'giorno')::date > current_date + 1
         or (v_sim ->> 'creata_il')::timestamptz > v_domani
         or (v_sim ->> 'modificato_il')::timestamptz > v_domani,
         false)
       or exists (
         select 1 from jsonb_array_elements(v_frecce) f where (f.value ->> 'modificato_il')::timestamptz > v_domani
       ) then
      v_motivo := 'data_futura';
    -- L'id di una freccia non passa da una simulazione a un'altra.
    elsif exists (
      select 1 from jsonb_array_elements(v_frecce) f
      join public.frecce_orologio x on x.id = (f.value ->> 'id')::uuid
      where x.simulazione_id <> v_id
    ) then
      v_motivo := 'freccia_non_valida';
    end if;

    if v_motivo is null then
      -- La riga resta bloccata fino alla fine: il telefono non la può prendere a metà.
      select * into v_riga from public.simulazioni s where s.id = v_id for update;
      if not found and v_sim is not null then
        insert into public.simulazioni
          (id, atleta_id, giorno, formato, distanza, bersaglio, compound, creata_il, modificato_il, padrone)
        values (
          v_id, v_atleta, (v_sim ->> 'giorno')::date, v_sim ->> 'formato', (v_sim ->> 'distanza')::integer,
          v_sim ->> 'bersaglio', coalesce((v_sim ->> 'compound')::boolean, false),
          (v_sim ->> 'creata_il')::timestamptz, (v_sim ->> 'modificato_il')::timestamptz, 'orologio'
        )
        on conflict (id) do nothing;
        select * into v_riga from public.simulazioni s where s.id = v_id for update;
      end if;

      -- Niente riga, o di un altro atleta (stessa risposta: non si dice che esiste).
      if v_riga.id is distinct from v_id or v_riga.atleta_id <> v_atleta then
        v_motivo := 'non_trovata';
      elsif v_riga.conclusa then
        -- Conclusa: va bene solo se è tutta roba che c'è già (l'orologio non aveva avuto la risposta).
        if (coalesce((v_sim ->> 'eliminata')::boolean, false) and not v_riga.eliminata)
           or exists (
             select 1 from jsonb_array_elements(v_frecce) f
             where not exists (
               select 1 from public.frecce_orologio x
               where x.id = (f.value ->> 'id')::uuid
                 and x.simulazione_id = v_id
                 and x.modificato_il >= (f.value ->> 'modificato_il')::timestamptz
             )
           ) then
          v_motivo := 'conclusa';
        else
          v_accettate := v_accettate || to_jsonb(v_id);
          continue;
        end if;
      elsif v_riga.padrone <> 'orologio' then
        v_motivo := 'presa_dal_telefono';
      end if;
    end if;

    if v_motivo is not null then
      v_rifiutate := v_rifiutate || jsonb_build_object('id', v_id, 'motivo', v_motivo);
      continue;
    end if;

    -- Prima le frecce annullate: liberano il posto a quelle nuove con lo stesso indice.
    for v_freccia in
      select n.id, n.indice, n.valore, coalesce(n.eliminata, false) as eliminata, n.modificato_il
      from jsonb_to_recordset(v_frecce)
        as n(id uuid, indice integer, valore text, eliminata boolean, modificato_il timestamptz)
      order by coalesce(n.eliminata, false) desc, n.modificato_il
    loop
      insert into public.frecce_orologio as x (id, simulazione_id, indice, valore, eliminata, modificato_il)
      values (
        v_freccia.id, v_id, v_freccia.indice, v_freccia.valore, v_freccia.eliminata, v_freccia.modificato_il
      )
      on conflict (id) do update
      set indice = excluded.indice,
          valore = excluded.valore,
          eliminata = excluded.eliminata,
          modificato_il = excluded.modificato_il
      where x.modificato_il < excluded.modificato_il and x.simulazione_id = excluded.simulazione_id;
    end loop;

    -- Si ricompone la simulazione. Valori e quantità li controllano i vincoli di `simulazioni`.
    v_valori := (
      select coalesce(jsonb_agg(x.valore order by x.indice), '[]'::jsonb)
      from public.frecce_orologio x
      where x.simulazione_id = v_id and not x.eliminata
    );
    v_conclusa := coalesce((v_sim ->> 'conclusa')::boolean, false);
    v_eliminata := v_riga.eliminata or coalesce((v_sim ->> 'eliminata')::boolean, false);
    v_modificato := greatest(
      v_riga.modificato_il,
      (v_sim ->> 'modificato_il')::timestamptz,
      (select max((f.value ->> 'modificato_il')::timestamptz) from jsonb_array_elements(v_frecce) f)
    );

    update public.simulazioni s
    set frecce = v_valori,
        conclusa = v_conclusa,
        eliminata = v_eliminata,
        padrone = case when v_conclusa then 'telefono' else 'orologio' end,
        modificato_il = v_modificato
    where s.id = v_id
      and (s.frecce, s.conclusa, s.eliminata) is distinct from (v_valori, v_conclusa, v_eliminata);

    v_accettate := v_accettate || to_jsonb(v_id);
  end loop;

  update public.orologi o set usato_il = now() where o.id = v_orologio;
  return jsonb_build_object('accettate', v_accettate, 'rifiutate', v_rifiutate);
end;
$$;

revoke all on function public.orologio_invia(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.orologio_invia(text, jsonb, jsonb) to anon;

-- Le funzioni per la web app (ognuno solo per il proprio atleta) ----------------------------------------------------
-- Il codice scritto nell'app. Vero = collegato; falso = codice sbagliato, scaduto o già usato.
create function public.conferma_orologio(p_codice text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  io uuid := public.mio_atleta_id();
begin
  if io is null then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;
  update public.orologi o
  set atleta_id = io, collegato_il = now(), codice = null, codice_scade_il = null
  where o.codice = upper(regexp_replace(p_codice, '\s', '', 'g')) and o.codice_scade_il > now();
  return found;
end;
$$;

revoke all on function public.conferma_orologio(text) from public, anon;
grant execute on function public.conferma_orologio(text) to authenticated;

create function public.miei_orologi()
returns table (id uuid, nome text, piattaforma text, collegato_il timestamptz, usato_il timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.nome, o.piattaforma, o.collegato_il, o.usato_il
  from public.orologi o
  where o.atleta_id = public.mio_atleta_id()
  order by o.collegato_il, o.id;
$$;

revoke all on function public.miei_orologi() from public, anon;
grant execute on function public.miei_orologi() to authenticated;

-- Vero se c'era (ed era proprio): l'orologio smette subito di poter scrivere.
create function public.scollega_orologio(p_id uuid) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.orologi o where o.id = p_id and o.atleta_id = public.mio_atleta_id();
  return found;
end;
$$;

revoke all on function public.scollega_orologio(uuid) from public, anon;
grant execute on function public.scollega_orologio(uuid) to authenticated;

-- "Continua sul telefono": la simulazione passa al telefono (ripetibile).
create function public.prendi_simulazione(p_id uuid) returns public.simulazioni
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.simulazioni;
begin
  update public.simulazioni s
  set padrone = 'telefono'
  where s.id = p_id and s.padrone = 'orologio' and public.allenamento_proprio(s.atleta_id);

  select * into r from public.simulazioni s where s.id = p_id and public.allenamento_proprio(s.atleta_id);
  if not found then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;
  return r;
end;
$$;

revoke all on function public.prendi_simulazione(uuid) from public, anon;
grant execute on function public.prendi_simulazione(uuid) to authenticated;

-- Il telefono non cambia una simulazione che l'orologio sta segnando -------------------------------------------------
-- Stessi parametri di prima: restituisce la riga del server, come quando vince il server.
create or replace function public.salva_simulazione(
  p_id uuid,
  p_atleta uuid,
  p_giorno date,
  p_formato text,
  p_distanza integer,
  p_bersaglio text,
  p_frecce jsonb,
  p_conclusa boolean,
  p_eliminata boolean,
  p_creata_il timestamptz,
  p_modificato_il timestamptz,
  p_note jsonb default null,
  p_posizioni jsonb default null,
  p_compound boolean default null
) returns public.simulazioni
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.simulazioni;
begin
  if not public.allenamento_proprio(p_atleta) then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;
  if exists (select 1 from public.simulazioni where id = p_id and atleta_id <> p_atleta) then
    raise exception 'Accesso non valido' using errcode = '42501';
  end if;

  insert into public.simulazioni
    (id, atleta_id, giorno, formato, distanza, bersaglio, frecce, note, posizioni, compound, conclusa,
     eliminata, creata_il, modificato_il)
  values
    (p_id, p_atleta, p_giorno, p_formato, p_distanza, p_bersaglio, p_frecce, coalesce(p_note, '{}'::jsonb),
     coalesce(p_posizioni, '[]'::jsonb), coalesce(p_compound, false), p_conclusa, p_eliminata, p_creata_il,
     p_modificato_il)
  on conflict (id) do update
  set giorno = excluded.giorno,
      formato = excluded.formato,
      distanza = excluded.distanza,
      bersaglio = excluded.bersaglio,
      frecce = excluded.frecce,
      note = case when p_note is null then public.simulazioni.note else p_note end,
      posizioni = case when p_posizioni is null then public.simulazioni.posizioni else p_posizioni end,
      compound = case when p_compound is null then public.simulazioni.compound else p_compound end,
      conclusa = excluded.conclusa,
      eliminata = excluded.eliminata,
      modificato_il = excluded.modificato_il
  where public.simulazioni.modificato_il < excluded.modificato_il
    and public.simulazioni.padrone = 'telefono';

  select * into r from public.simulazioni where id = p_id;
  return r;
end;
$$;

-- Revoca dell'accesso: via anche gli orologi ------------------------------------------------------------------------
create function public.orologi_revocati() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.utente_id is distinct from new.utente_id or (old.attivo and not new.attivo) then
    delete from public.orologi o where o.atleta_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.orologi_revocati() from public, anon, authenticated;

create trigger atleti_orologi_revocati after update of utente_id, attivo on public.atleti
for each row execute function public.orologi_revocati();
