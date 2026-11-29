import { useAtletaCorrente } from '../accesso/contesto'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Gara, RigaClassifica } from '@arco/shared'
import { useSincronizzazione } from '../sync/contesto'

import type { Invito } from '../sync/righe'
export type { Invito } from '../sync/righe'

/** Oggi come "AAAA-MM-GG", nell'ora del telefono. */
export function oggi(adesso: Date = new Date()): string {
  const due = (n: number) => String(n).padStart(2, '0')
  return `${adesso.getFullYear()}-${due(adesso.getMonth() + 1)}-${due(adesso.getDate())}`
}

/** Tutte le gare salvate sul telefono; `undefined` finché si leggono. Si aggiorna da sola. */
export function useGare(): Gara[] | undefined {
  const { db } = useSincronizzazione()
  return useLiveQuery(() => db.gare.toArray(), [db])
}

/** Una gara: `undefined` finché si legge, `null` se non esiste. */
export function useGara(codice: string): Gara | null | undefined {
  const { db } = useSincronizzazione()
  return useLiveQuery(async () => (await db.gare.get(codice)) ?? null, [db, codice])
}

/** L'invito di una gara: `undefined` finché si legge, `null` se non c'è. */
export function useInvito(codice: string): Invito | null | undefined {
  const { db } = useSincronizzazione()
  return useLiveQuery(async () => (await db.inviti.get(codice)) ?? null, [db, codice])
}

/** I codici delle gare a cui ha partecipato l'atleta collegato (anche quelle che si conoscono solo dal PDF). */
export function useMieGare(): Set<string> | undefined {
  const { db } = useSincronizzazione()
  const { id } = useAtletaCorrente()
  return useLiveQuery(async () => {
    const righe = await db.partecipazioni.where('atleta_id').equals(id).toArray()
    const dalPdf = await db.classifiche.where('atleta_id').equals(id).toArray()
    return new Set([...righe, ...dalPdf].map((r) => r.gara_codice))
  }, [db, id])
}

/** La classifica salvata di una gara (tutte le categorie); `undefined` finché si legge, vuota se non c'è. */
export function useClassifica(codice: string): RigaClassifica[] | undefined {
  const { db } = useSincronizzazione()
  return useLiveQuery(
    () => db.classifiche.where('gara_codice').equals(codice).toArray(),
    [db, codice],
  )
}
