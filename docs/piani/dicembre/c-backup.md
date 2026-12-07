# Scheda C — backup settimanale del database

Modello: Sonnet 5.5, sforzo medio. GitHub Actions + Cloudflare R2. Una PR. **Serve Mattia** per due passi.

## Perché

Il piano gratuito di Supabase non ha backup scaricabili: se si perde il database si perdono allenamenti,
simulazioni, sondaggi e tacche (i dati Fitarco si possono rileggere, quelli degli atleti no).

## Cosa

- Workflow `.github/workflows/backup.yml`: ogni **domenica** (e a mano con `workflow_dispatch`) fa il dump del
  database (`supabase db dump` per schema e dati, o `pg_dump` con la stringa di connessione), lo **cifra** e lo
  carica in un bucket **privato** di Cloudflare R2 (gratuito fino a 10 GB). Si tengono le **ultime 8** copie.
- **La repo è pubblica**: nei log niente dati né segreti; il file mai come artifact di GitHub (sarebbe scaricabile);
  sempre cifrato prima di uscire dal runner (per esempio `age` o `gpg --symmetric` con una passphrase segreta).
- Mai letture di Fitarco (regola: le Actions servono solo ai test… e ora al backup).
- `supabase/README.md`: sezione "Backup e ripristino" con i passi per scaricare l'ultima copia, decifrarla e
  ripristinarla in un progetto Supabase nuovo. La sessione **prova una volta** il ripristino in locale se ha gli
  strumenti, altrimenti lo scrive come da fare.

## Passi di Mattia (la sessione lo guida, ma password e chiavi le scrive lui)

1. Cloudflare → R2: creare il bucket privato `arcieri-eugubini-backup` (o con `npx wrangler@4.152.0 r2 bucket
   create …`, login già fatto) e un token API R2 solo per quel bucket.
2. GitHub → Settings → Secrets: la stringa di connessione o la password del database Supabase, i dati del token
   R2 e la passphrase della cifratura (da conservare anche fuori, es. gestore di password: senza, i backup non si
   aprono).

## Test

Lo script del workflow si prova con una prima esecuzione manuale dopo l'unione (la regia la lancia con `gh
workflow run backup.yml` e controlla che nel bucket ci sia il file); i nomi dei segreti e la rotazione delle 8 copie
in un piccolo script con test se c'è logica (es. quali copie cancellare).
