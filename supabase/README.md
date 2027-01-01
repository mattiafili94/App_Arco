# Supabase: database e accessi

Il server dell'app. Qui ci sono:

| Cartella | Cosa contiene |
|---|---|
| `migrations/` | le tabelle e i permessi (in ordine di data) |
| `tests/database/` | i test dei permessi (pgTAP): girano su GitHub a ogni PR, su un Supabase di prova |
| `functions/crea-accesso/` | la funzione del server che crea e revoca i link personali |
| `functions/aggiorna-fitarco/` | la funzione del server che legge e salva i dati Fitarco (lista di lavoro) |
| `functions/prova-fitarco/` | prova (temporanea) che il sito Fitarco risponda dal cloud: non resta pubblicata |
| `functions/_shared/` | regole comuni ad app e server (codice, link, email tecnica) e parti comuni delle funzioni (`http.ts`, `clienti.ts`) |
| `config.toml` | impostazioni: nessuna iscrizione libera, niente email di conferma, codici di 10+ caratteri |

**Mai** mettere nella repo o in chat: la password del database, la chiave segreta (`service_role` / `secret`),
i codici personali. La chiave **pubblica** (`publishable`) invece è fatta per stare nell'app.

## Messa in funzione (una volta sola)

1. **Progetto**: su https://supabase.com crea un progetto (regione Europa, Francoforte). Conserva la password
   del database in un posto sicuro (non serve in chat).
2. **Accesso dal Terminale**: `npx supabase login` (si apre il browser, confermi).
3. **Collegamento della repo al progetto**: `npx supabase link --project-ref <id del progetto>`
   (l'id è nell'indirizzo del progetto: `supabase.com/dashboard/project/<id>`). Chiede la password del database:
   la scrivi tu nel Terminale.
4. **Tabelle e permessi**: `npx supabase db push`.
5. **Impostazioni dell'accesso** (nessuna iscrizione libera, ecc.): `npx supabase config push`.
6. **Funzione del server**:
   - `npx supabase functions deploy crea-accesso --use-api`
   - `npx supabase secrets set INDIRIZZO_APP=https://arcieri-eugubini.pages.dev`
7. **Cloudflare Pages** → progetto `arcieri-eugubini` → Settings → Variables and Secrets, sia per Production che
   per Preview:
   - `VITE_SUPABASE_URL` = `https://<id del progetto>.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = la chiave **publishable** (Supabase → Project Settings → API Keys)

   poi ripubblica (Deployments → Retry deployment, oppure unendo una PR).

## Il primo amministratore (il tuo accesso)

L'app crea gli accessi solo per chi è già amministratore: il primo si crea a mano, una volta sola.

1. Nel Terminale, dalla cartella del progetto: `npm run genera-codice -- <tua matricola>`.
   Mostra l'email tecnica e il codice **solo** lì: copialo.
2. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**:
   email = l'email tecnica, password = il codice, spunta **Auto Confirm User**.
3. Supabase → **SQL Editor**, sostituisci matricola, nome e cognome ed esegui:

   ```sql
   insert into public.atleti (matricola, nome, cognome, ruolo, utente_id)
   select '<matricola>', '<Nome>', '<Cognome>', 'amministratore', id
   from auth.users
   where email = 'matricola-<matricola>@accesso.arcieri-eugubini.pages.dev';
   ```

4. Apri l'app, **Accedi** con matricola e codice. Da Impostazioni → Amministrazione aggiungi gli altri atleti e
   genera i loro link.

Il tuo stesso accesso non si rigenera dall'app (per non chiuderti fuori per sbaglio): se serve, ripeti i passi 1–2
su quel tuo utente (Authentication → Users → … → Reset password, oppure eliminalo e ricrealo, poi rifai il passo 3
con `update public.atleti set utente_id = ...`).

## Aggiornamento dei dati Fitarco (`aggiorna-fitarco`)

La funzione legge da Fitarco calendario, schede, inviti, PDF dei risultati e ranking, un pezzo alla volta,
e scrive com'è andata nella tabella `letture` (il "diario", lo vede l'amministratore).

- Messa in funzione: `npx supabase secrets set AGGIORNA_CHIAVE=<lettere a caso>` e
  `npx supabase functions deploy aggiorna-fitarco --use-api --no-verify-jwt`. La chiave serve anche al
  controllo giornaliero (Fase 2.5): non metterla in chat né nella repo.
- Un giro a mano (al massimo 6 letture):
  `curl -X POST https://<id del progetto>.supabase.co/functions/v1/aggiorna-fitarco -H "x-aggiorna-chiave: <chiave>"`
- Mettere in lista le classifiche (ranking): stesso comando con `-d '{"azione":"ranking"}'`.
- Diario delle ultime letture (SQL Editor):
  `select creato_il, tipo, chiave, esito, messaggio from letture order by creato_il desc limit 50;`
- Lista di lavoro: `select * from coda_letture order by priorita desc, da_fare_dal;`

## Notifiche push "nuovo invito" (una volta sola)

1. Crea le chiavi VAPID con `npx web-push generate-vapid-keys`: escono una chiave **pubblica** e una
   **privata**. La privata non va in chat né nella repo.
2. Mettile su Supabase (sostituisci i due segnaposto):
   `npx supabase secrets set VAPID_PRIVATE_KEY=<chiave privata> VAPID_PUBLIC_KEY=<chiave pubblica>`
3. Applica la migrazione e pubblica la funzione:
   `npx supabase db push` e `npx supabase functions deploy aggiorna-fitarco --use-api --no-verify-jwt`.
4. Metti la chiave pubblica su Cloudflare Pages come variabile `VITE_VAPID_PUBLIC_KEY` (Production e
   Preview: non è un segreto) e ripubblica l'app.
5. Prova: dal telefono accendi "Notifiche → Nuovi inviti" nelle Impostazioni, poi controlla la riga con
   `select endpoint, creato_il from iscrizioni_push;`. Coda delle notifiche:
   `select * from notifiche order by id desc limit 20;` (la risposta di un giro a mano dice anche quante
   ne sono partite).

## Prova di lettura di Fitarco dal cloud

`functions/prova-fitarco/` fa **una** richiesta al calendario Fitarco dal server e dice se il sito risponde
(fatta l'8/11/2026: superata). Non resta pubblicata: si pubblica, si prova una volta e si elimina.

1. Una chiave usa e getta (non serve conservarla): `npx supabase secrets set PROVA_FITARCO_CHIAVE=<lettere a caso>`
2. `npx supabase functions deploy prova-fitarco --use-api --no-verify-jwt`
3. Una sola chiamata: `curl -X POST https://<id del progetto>.supabase.co/functions/v1/prova-fitarco -H "x-prova: <chiave>"`
   → `stato_http` 200 e `lettura` "ok" vuol dire che passa.
4. Subito dopo: `npx supabase functions delete prova-fitarco` e `npx supabase secrets unset PROVA_FITARCO_CHIAVE`.

## Backup e ripristino

Il piano gratuito di Supabase non ha backup scaricabili. Ogni **domenica alle 4:17 UTC** (e a mano) il workflow
`.github/workflows/backup.yml` fa il dump del database (schema `public` + utenti degli accessi), lo **cifra** con
gpg (AES256) e lo carica nel bucket privato R2 `arcieri-eugubini-backup`. Restano le ultime **8** copie
(`arco-AAAA-MM-GGTHHMMZ.tar.gpg`). Il file non è mai un artifact di GitHub e nei log non c'è nessun dato.

### Messa in funzione (una volta sola, la fa Mattia)

1. Cloudflare → R2 → crea il bucket **privato** `arcieri-eugubini-backup` (oppure
   `npx wrangler@4.152.0 r2 bucket create arcieri-eugubini-backup`). Poi "Manage R2 API Tokens" → token con
   permesso _Object Read & Write_ **solo su quel bucket**: ti dà _Access Key ID_ e _Secret Access Key_. L'_Account
   ID_ è nella pagina R2.
2. GitHub → repo → Settings → Secrets and variables → Actions → _New repository secret_ (li scrivi tu):

   | Segreto               | Valore                                                                                                         |
   | --------------------- | -------------------------------------------------------------------------------------------------------------- |
   | `BACKUP_DB_URL`       | Supabase → Connect → **Session pooler** (porta 5432, utente `postgres.<id>`), con la password del database    |
   | `BACKUP_PASSPHRASE`   | frase lunga a tua scelta. **Salvala anche nel gestore di password**: senza, i backup non si aprono             |
   | `R2_ACCOUNT_ID`       | Account ID di Cloudflare                                                                                       |
   | `R2_ACCESS_KEY_ID`    | dal token R2                                                                                                   |
   | `R2_SECRET_ACCESS_KEY`| dal token R2                                                                                                   |
   | `R2_BUCKET`           | `arcieri-eugubini-backup`                                                                                      |

3. Prima prova: `gh workflow run backup.yml`, poi controlla che nel bucket ci sia il file.

### Ripristino (in un progetto Supabase nuovo)

1. Scarica l'ultima copia: dashboard R2 → bucket → il file più recente (o con `aws s3 cp` e l'endpoint R2).
2. Decifra (ti chiede la passphrase) e apri: `gpg --output arco.tar --decrypt arco-….tar.gpg` e `tar -xf arco.tar`
   → `public.dump` e `auth.dump`.
3. Nel progetto nuovo applica prima le migrazioni (`npx supabase link …`, `npx supabase db push`), così ci sono
   schema, ruoli e funzioni. Poi, con la stringa di connessione del progetto nuovo (`$NUOVO`):
   - `pg_restore --data-only --no-owner -d "$NUOVO" auth.dump`
   - `pg_restore --data-only --no-owner -d "$NUOVO" public.dump` **da ripetere 3 volte** (vedi sotto)

   Il dump non ha l'ordine giusto tra tabelle collegate: alla prima passata alcune tabelle falliscono ("COPY
   failed … violates foreign key"), alla seconda e alla terza si riempiono. Gli errori "COPY failed" e
   "duplicate key" delle ripetizioni sono normali. **Non usare `--disable-triggers`**: l'utente `postgres` di
   Supabase non è superutente e il comando dà "permission denied: … is a system trigger", lasciando tabelle vuote.
   Alla fine controlla che le tabelle abbiano righe (`select count(*) from public.atleti;` ecc.).
4. Aggiorna `VITE_SUPABASE_URL` e la chiave su Cloudflare Pages, i segreti delle funzioni (`npx supabase secrets
set …`), pubblica le funzioni e il Worker (`workers/controllo`). I telefoni rifanno il primo giro da soli.

> Provato il 7/12/2026 su un Supabase locale con la copia vera del bucket: decifratura, apertura e ripristino
> riusciti (tutte le tabelle piene tranne una che è vuota anche nell'originale; 5 righe in più rispetto a un
> ripristino da superutente, create dai trigger). Non provato su un progetto Supabase vero nel cloud.

## Comandi utili

| Comando | Cosa fa |
|---|---|
| `npm run test:db` | test dei permessi (serve Docker in locale; su GitHub girano da soli) |
| `npx supabase db push` | applica al progetto le migrazioni nuove |
| `npx supabase functions deploy crea-accesso --use-api` | pubblica la funzione del server |
