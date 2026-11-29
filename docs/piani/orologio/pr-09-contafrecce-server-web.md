# PR 9 — Server e web app: sessioni del contafrecce

**Obiettivo**: le frecce contate sull'orologio arrivano nell'allenamento del giorno **senza toccare** il numero
delle frecce libere scritto sul telefono. Modello: Sonnet 5.5 alto; revisione Opus prima dell'unione (permessi e
sincronizzazione). Dipende dalla PR 1.

## Da leggere

`CLAUDE.md` (sincronizzazione, Dexie, `cambiamenti`); la migrazione della PR 1 (`orologio_invia`, controlli del
segreto: riusarli); `20261111120000_allenamento.sql` (`frecce_libere`); `apps/web/src/sync/tabelle.ts`,
`sync/db.ts`, la funzione `cambiamenti` (`20261129150000_cambiamenti.sql`); `apps/web/src/pagine/GiornoAllenamento.tsx`.

## Cosa fare

- Tabella **`sessioni_frecce`**: `id` (dall'orologio), `atleta_id`, `giorno`, `frecce` (0…2000), `arco` (codici di
  `DIVISIONI` in `packages/shared/src/atleti.ts`: OL, CO, AN, AI, LB), `iniziata_il`, `modificato_il`,
  `eliminata`, `aggiornato_il`. Lettura per `allenamento_accessibile` (anche l'allenatore), scrittura solo dal
  server.
- Funzione nuova **`orologio_invia_sessioni(p_segreto, p_sessioni jsonb)`** (non si cambia `orologio_invia`: niente
  versioni da tenere): per `id`, vince `modificato_il` più recente; stessi controlli della PR 1.
- Sincronizzazione: la tabella entra in `cambiamenti`, `sync/tabelle.ts` (solo lettura, non in `SCRIVIBILI`) e in
  una nuova versione Dexie con il suo tipo; eliminazioni nel registro `eliminazioni` come le altre tabelle.
- Web app, giorno di allenamento: "Frecce libere: 40 **+ 120 dall'orologio**" e totali della settimana con anche
  queste. Le simulazioni restano contate a parte come oggi.
- `npm run tipi:db` e tipi dell'app.

## Test

pgTAP: segreto sbagliato / atleta revocato → no; stessa sessione due volte → una riga; più recente vince;
l'allenatore legge, gli altri no. Vitest: somma per giorno e settimana. Componente: giorno con e senza frecce
dall'orologio. Test della sincronizzazione: la tabella nuova arriva nel giro unico.

## Finito quando

CI verde, revisione Opus. Poi, con l'ok di Mattia: `db push`, unione.
