import { useLiveQuery } from 'dexie-react-hooks'
import { useSincronizzazione } from './contesto'
import { contaDaInviare } from './motore'

/** Quante modifiche fatte sul telefono non sono ancora arrivate al server. `undefined` finché si leggono. */
export function useModificheDaInviare(): number | undefined {
  const { db } = useSincronizzazione()
  return useLiveQuery(() => contaDaInviare(db), [db])
}
