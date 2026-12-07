/**
 * Le regole del segnapunti per gli orologi (Garmin e Wear OS), prese da `segnapunti.ts` (che le prende dal
 * modello dei formati, `formati.ts`).
 * `npm run formati:orologio` le scrive in `generati/formati-orologio.json`: le app degli orologi leggono quel
 * file, così telefono e orologio non possono avere regole diverse. Qui non si decide niente: si ricopia.
 * Le importazioni hanno `.ts` perché questo file lo esegue anche Node, senza compilazione.
 */
import {
  bersagliAmmessi,
  DISTANZE_OUTDOOR,
  eAPiazzole,
  eIndoor,
  etichetteConteggi,
  ETICHETTE_BERSAGLIO,
  ETICHETTE_FORMATO,
  FORMATI,
  frecceTotaliSimulazione,
  haTimer,
  nomeSimulazione,
  proveDelFormato,
  puntiFreccia,
  unitaDiTiro,
  valoriAmmessi,
  type FormatoSimulazione,
} from './segnapunti.ts'

function formatoPerOrologio(formato: FormatoSimulazione) {
  // Solo l'outdoor fa scegliere la distanza.
  const daScegliere = eIndoor(formato) || eAPiazzole(formato) ? [] : DISTANZE_OUTDOOR
  const etichetta = ETICHETTE_FORMATO[formato]
  return {
    codice: formato,
    // Lo schermo è stretto: "Round 70/60/50 m" diventa "Round", la distanza si sceglie dopo.
    etichetta: etichetta.replace(` ${DISTANZE_OUTDOOR.join('/')} m`, ''),
    // Il nome della simulazione una volta scelta la distanza ("70 m", "Doppio 60 m"). Vuoto se non si sceglie.
    distanze: daScegliere.map((distanza) => ({
      distanza,
      etichetta: nomeSimulazione({ formato, distanza }),
    })),
    bersagli: bersagliAmmessi(formato),
    timer: haTimer(formato),
    unita: unitaDiTiro(formato).maiuscolo,
    // Le prove senza `distanza` usano quella scelta (outdoor) o non ne hanno (campagna e 3D).
    prove: proveDelFormato(formato).map((p) => ({
      ...(daScegliere.length === 0 && p.distanza !== null ? { distanza: p.distanza } : {}),
      frecce: p.frecceTotali,
      frecceVolee: p.frecceVolee,
      volee: p.frecceTotali / p.frecceVolee,
      frecceParziale: p.frecceParziale,
    })),
    frecceTotali: frecceTotaliSimulazione({ formato, distanza: null }),
    // "10+X" vuol dire che si contano insieme i 10 e le X.
    conteggi: etichetteConteggi(formato).map((e) => ({ etichetta: e, valori: e.split('+') })),
  }
}

export function formatiOrologio() {
  const bersagli = [...new Set(FORMATI.flatMap(bersagliAmmessi))]
  const valori = [...new Set(bersagli.flatMap(valoriAmmessi))]
  return {
    formati: FORMATI.map(formatoPerOrologio),
    bersagli: Object.fromEntries(
      bersagli.map((b) => [b, { etichetta: ETICHETTE_BERSAGLIO[b], valori: valoriAmmessi(b) }]),
    ),
    punti: Object.fromEntries(valori.map((v) => [v, puntiFreccia(v)])),
  }
}

/** Il testo del file generato. */
export const jsonFormatiOrologio = () => JSON.stringify(formatiOrologio(), null, 2) + '\n'
