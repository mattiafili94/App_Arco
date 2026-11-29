/**
 * Il motore dell'aggiornamento dei dati Fitarco: esegue la lista di lavoro un pezzo alla volta.
 *
 * Database (`Archivio`) e sito Fitarco (`Fonte`) arrivano dall'esterno: la funzione del server passa
 * quelli veri, i test quelli finti. Ogni lettura: legge, controlla (lettori + sentinella), salva solo
 * le novità e scrive nel diario `letture` com'è andata.
 *
 * Diviso in tre file: `archivio.ts` (tipi e stato), `letture.ts` (le singole letture), `giro.ts` (il giro).
 */
export * from './archivio.ts'
export { aggiornaClassifica, type EsitoClassifica } from './letture.ts'
export * from './giro.ts'
