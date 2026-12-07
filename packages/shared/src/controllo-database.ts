/**
 * Controllo dei tipi dell'app contro le colonne vere del database (tipi generati in `database.ts` con
 * `npm run tipi:db`). Solo tipi: niente codice che gira.
 *
 * Se una colonna viene rinominata o tolta (in una migrazione) e un tipo dell'app la usa ancora, `npm run check`
 * si ferma qui con un errore del tipo "Type '"nome_colonna"' does not satisfy the constraint 'never'": il nome tra
 * virgolette è il campo dell'app che nel database non c'è più. I campi che esistono solo sul telefono vanno
 * elencati a parte (terzo parametro), con il loro motivo.
 */
import type { Database } from './database'
import type { GiornoAllenamento, SessioneFrecce } from './allenamento'
import type { Partecipazione } from './atleti'
import type { ClassificaRanking, MiaPosizione } from './classifica'
import type { Gara } from './gare'
import type { Orologio } from './orologi'
import type { RigaClassifica } from './risultati'
import type { Simulazione } from './segnapunti'
import type { RispostaSondaggio, Sondaggio } from './sondaggi'
import type { PosizioneMirino, TaccaMirino } from './tacche'

type Tabelle = Database['public']['Tables']
type Funzioni = Database['public']['Functions']

/** Le colonne di una tabella del database. */
export type ColonneDi<T extends keyof Tabelle> = keyof Tabelle[T]['Row']

/** I campi di `Tipo` che non sono colonne di `Tabella` (né campi solo del telefono): deve restare vuoto. */
export type CampiSenzaColonna<
  Tipo,
  Tabella extends keyof Tabelle,
  SoloTelefono extends PropertyKey = never,
> = Exclude<keyof Tipo, ColonneDi<Tabella> | SoloTelefono>

/** Accetta solo `never`: con un campo senza colonna la compilazione si ferma e dice quale. */
export type DeveEssereVuoto<T extends never> = T

export type ControlloGare = DeveEssereVuoto<CampiSenzaColonna<Gara, 'gare'>>
/** `dalPdf`: la partecipazione aggiunta dall'app leggendo il PDF (`partecipazioniConPdf`), non è nel database. */
export type ControlloPartecipazioni = DeveEssereVuoto<
  CampiSenzaColonna<Partecipazione, 'partecipazioni', 'dalPdf'>
>
export type ControlloClassifiche = DeveEssereVuoto<CampiSenzaColonna<RigaClassifica, 'classifiche'>>
export type ControlloClassificheRanking = DeveEssereVuoto<
  CampiSenzaColonna<ClassificaRanking, 'classifiche_ranking'>
>
export type ControlloAllenamento = DeveEssereVuoto<
  CampiSenzaColonna<GiornoAllenamento, 'allenamento_giorni'>
>
export type ControlloSessioniFrecce = DeveEssereVuoto<
  CampiSenzaColonna<SessioneFrecce, 'sessioni_frecce'>
>
export type ControlloTacche = DeveEssereVuoto<CampiSenzaColonna<TaccaMirino, 'tacche_mirino'>>
export type ControlloPosizioniMirino = DeveEssereVuoto<
  CampiSenzaColonna<PosizioneMirino, 'posizioni_mirino'>
>
export type ControlloSimulazioni = DeveEssereVuoto<CampiSenzaColonna<Simulazione, 'simulazioni'>>
export type ControlloSondaggi = DeveEssereVuoto<CampiSenzaColonna<Sondaggio, 'sondaggi'>>
export type ControlloRisposte = DeveEssereVuoto<
  CampiSenzaColonna<RispostaSondaggio, 'risposte_sondaggio'>
>
/** "La tua posizione" arriva dalla funzione `mie_classifiche`, non da una tabella. */
export type ControlloMiePosizioni = DeveEssereVuoto<
  Exclude<keyof MiaPosizione, keyof Funzioni['mie_classifiche']['Returns'][number]>
>
/** Gli orologi collegati arrivano dalla funzione `miei_orologi`. */
export type ControlloOrologi = DeveEssereVuoto<
  Exclude<keyof Orologio, keyof Funzioni['miei_orologi']['Returns'][number]>
>
