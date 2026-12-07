import { useLiveQuery } from 'dexie-react-hooks'
import { aggiungiGiorni, simulazioniVisibili, type Simulazione } from '@arco/shared'
import { useAtletaCorrente } from '../accesso/contesto'
import { useSincronizzazione } from '../sync/contesto'
import type { GiornoSalvato, PosizioneSalvata, SessioneSalvata, TaccaSalvata } from '../sync/righe'

/** L'atleta di cui si guarda l'allenamento: quello collegato, o un atleta seguito (allenatore). */
function useAtletaScelto(atletaId?: string): string {
  const { id } = useAtletaCorrente()
  return atletaId ?? id
}

/** I giorni di allenamento di una settimana (da lunedì `inizio`), dal telefono. `undefined` finché si leggono. */
export function useSettimanaAllenamento(
  inizio: string,
  atletaId?: string,
): GiornoSalvato[] | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(
    () =>
      db.allenamento_giorni
        .where('[atleta_id+giorno]')
        .between([id, inizio], [id, aggiungiGiorni(inizio, 6)], true, true)
        .toArray(),
    [db, id, inizio],
  )
}

/** Un giorno: `null` se non c'è ancora niente, `undefined` finché si legge. */
export function useGiornoAllenamento(
  giorno: string,
  atletaId?: string,
): GiornoSalvato | null | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(
    async () => (await db.allenamento_giorni.get([id, giorno])) ?? null,
    [db, id, giorno],
  )
}

/** Quanti giorni hanno modifiche non ancora arrivate al server. */
export function useModificheDaInviare(): number | undefined {
  const { db } = useSincronizzazione()
  return useLiveQuery(() => db.allenamento_giorni.where('da_inviare').equals(1).count(), [db])
}

/** Le sessioni del contafrecce dell'orologio tra due giorni (compresi), anche quelle annullate. */
function useSessioniFrecce(
  dal: string,
  al: string,
  atletaId?: string,
): SessioneSalvata[] | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(
    () =>
      db.sessioni_frecce
        .where('[atleta_id+giorno]')
        .between([id, dal], [id, al], true, true)
        .toArray(),
    [db, id, dal, al],
  )
}

export const useSessioniFrecceGiorno = (giorno: string, atletaId?: string) =>
  useSessioniFrecce(giorno, giorno, atletaId)

export const useSessioniFrecceSettimana = (inizio: string, atletaId?: string) =>
  useSessioniFrecce(inizio, aggiungiGiorni(inizio, 6), atletaId)

/** Le simulazioni di un giorno (non cancellate), le più recenti per prime. */
export function useSimulazioniGiorno(giorno: string, atletaId?: string): Simulazione[] | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(
    async () =>
      simulazioniVisibili(await db.simulazioni.where('giorno').equals(giorno).toArray()).filter(
        (s) => s.atleta_id === id,
      ),
    [db, id, giorno],
  )
}

/** Le simulazioni di una settimana (non cancellate): servono alle frecce del riepilogo. */
export function useSimulazioniSettimana(
  inizio: string,
  atletaId?: string,
): Simulazione[] | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(
    async () =>
      simulazioniVisibili(
        await db.simulazioni
          .where('giorno')
          .between(inizio, aggiungiGiorni(inizio, 6), true, true)
          .toArray(),
      ).filter((s) => s.atleta_id === id),
    [db, id, inizio],
  )
}

/** Una simulazione: `null` se non esiste o è cancellata, `undefined` finché si legge. */
export function useSimulazione(
  idSimulazione: string,
  atletaId?: string,
): Simulazione | null | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(async () => {
    const s = await db.simulazioni.get(idSimulazione)
    return s && !s.eliminata && s.atleta_id === id ? s : null
  }, [db, id, idSimulazione])
}

/** Tutte le simulazioni dell'atleta (non cancellate): servono al confronto tra le medie. */
export function useSimulazioniAtleta(): Simulazione[] | undefined {
  const { db } = useSincronizzazione()
  const { id } = useAtletaCorrente()
  return useLiveQuery(
    async () => simulazioniVisibili(await db.simulazioni.where('atleta_id').equals(id).toArray()),
    [db, id],
  )
}

/** Le tacche del mirino dell'atleta (anche quelle tolte: le filtra chi le usa), dal telefono. */
export function useTacche(atletaId?: string): TaccaSalvata[] | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(() => db.tacche_mirino.where('atleta_id').equals(id).toArray(), [db, id])
}

/** Le posizioni del mirino dell'atleta, dal telefono. */
export function usePosizioniMirino(atletaId?: string): PosizioneSalvata[] | undefined {
  const { db } = useSincronizzazione()
  const id = useAtletaScelto(atletaId)
  return useLiveQuery(() => db.posizioni_mirino.where('atleta_id').equals(id).toArray(), [db, id])
}
