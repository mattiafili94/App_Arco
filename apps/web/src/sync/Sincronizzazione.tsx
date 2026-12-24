import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAccesso } from '../accesso/contesto'
import { Contesto, type FaseSincronizzazione, type StatoSincronizzazione } from './contesto'
import { dbPredefinito, type ArcoDb } from './db'
import { eObsoleta } from './versione'
import { inviaSoloModifiche, sincronizza, ultimaSincronizzazione } from './motore'

/** Ogni quanto si controllano le novità mentre l'app è aperta. */
export const INTERVALLO_MS = 5 * 60 * 1000
/** Tornando in primo piano si aggiorna solo se l'ultimo giro riuscito è più vecchio di così. */
export const MINIMO_RIENTRO_MS = 30 * 1000

/**
 * Tiene aggiornata la copia dei dati sul telefono (Fase 3.1). Si sincronizza all'apertura, quando torna
 * la rete, quando l'app torna in primo piano e ogni pochi minuti; se un giro non è riuscito, anche quando
 * l'accesso viene rinnovato. Senza rete non fa niente: l'app usa quello che c'è già. Da usare solo per chi
 * ha fatto l'accesso.
 */
export function Sincronizzazione({
  db = dbPredefinito(),
  intervalloMs = INTERVALLO_MS,
  children,
}: {
  db?: ArcoDb
  intervalloMs?: number
  children: ReactNode
}) {
  const { servizio, stato: accesso } = useAccesso()
  // L'atleta collegato, letto quando parte un giro: non deve farne partire uno in più.
  const io = accesso.tipo === 'membro' ? accesso.atleta.id : null
  const ioAttuale = useRef(io)
  useEffect(() => {
    ioAttuale.current = io
  }, [io])
  const [fase, setFase] = useState<FaseSincronizzazione>('ferma')
  const [ultima, setUltima] = useState<number | null>(null)
  const [appObsoleta, setAppObsoleta] = useState(false)
  const inCorso = useRef(false)
  // Una modifica arrivata mentre un lavoro era in corso: parte appena finisce.
  const inAttesa = useRef<'giro' | 'invio' | null>(null)
  // Quando è finito l'ultimo giro completo riuscito (ms), per frenare i rientri in primo piano.
  const ultimoGiroRiuscito = useRef<number | null>(null)
  // L'ultimo lavoro non è riuscito: si riprova appena l'accesso viene rinnovato.
  const daRiprovare = useRef(false)
  // L'accesso è stato rinnovato mentre un lavoro era in corso: se quel lavoro non riesce si ripete subito.
  const rinnovatoDurante = useRef(false)
  // Dopo l'uscita dalla schermata una sincronizzazione ancora in corso non deve più toccare lo stato.
  const montato = useRef(true)
  useEffect(() => {
    montato.current = true
    return () => {
      montato.current = false
    }
  }, [])

  /**
   * Un lavoro alla volta, e solo con la rete (altrimenti si resta com'è). `giro` = invio + scarico delle
   * novità; `invio` = solo l'invio delle modifiche locali. Con `accoda`, se un lavoro è già in corso quello
   * nuovo parte appena finisce (un giro vale anche per un invio).
   */
  const lavora = useCallback(
    async (lavoro: 'giro' | 'invio', accoda: boolean) => {
      if (!navigator.onLine) return
      if (inCorso.current) {
        if (accoda && !(lavoro === 'invio' && inAttesa.current === 'giro'))
          inAttesa.current = lavoro
        return
      }
      inCorso.current = true
      try {
        let giroCompleto = lavoro === 'giro'
        do {
          inAttesa.current = null
          rinnovatoDurante.current = false
          if (giroCompleto) {
            if (montato.current) setFase('in-corso')
            try {
              const esito = await sincronizza(
                servizio.remoto,
                db,
                Date.now,
                () => !montato.current,
                ioAttuale.current,
              )
              const quando = await ultimaSincronizzazione(db)
              if (montato.current) {
                setUltima(quando)
                // Anche se un invio non è riuscito: aggiornarsi può essere l'unico modo per inviare.
                setAppObsoleta(eObsoleta(__VERSIONE_APP__, esito.versioneMinima))
              }
              if (esito.erroreInvio !== null) throw esito.erroreInvio
              ultimoGiroRiuscito.current = Date.now()
              daRiprovare.current = false
              if (montato.current) setFase('ferma')
            } catch {
              daRiprovare.current = true
              if (rinnovatoDurante.current) inAttesa.current = 'giro'
              if (montato.current) setFase('errore')
            }
          } else {
            // Solo l'invio: lo stato cambia solo se non riesce (come per un giro completo).
            try {
              await inviaSoloModifiche(servizio.remoto, db)
            } catch {
              daRiprovare.current = true
              if (rinnovatoDurante.current) inAttesa.current = 'giro'
              if (montato.current) setFase('errore')
            }
          }
          giroCompleto = inAttesa.current === 'giro'
        } while (inAttesa.current !== null && montato.current)
      } finally {
        inCorso.current = false
      }
    },
    [servizio, db],
  )

  const aggiorna = useCallback(() => lavora('giro', false), [lavora])

  /**
   * Una modifica locale (es. l'allenamento): si inviano subito le righe da inviare, o appena finito il lavoro
   * in corso. Con `scarica` (la modifica l'ha fatta il server, non il telefono) si scarica anche il resto.
   */
  const modificato = useCallback(
    (opzioni?: { scarica?: boolean }) => {
      void lavora(opzioni?.scarica ? 'giro' : 'invio', true)
    },
    [lavora],
  )

  useEffect(() => {
    let attivo = true
    // Subito: quando è stato l'ultimo aggiornamento (si vede anche senza rete).
    void ultimaSincronizzazione(db).then((u) => attivo && setUltima(u))
    // Subito dopo il primo disegno dello schermo.
    const avvio = window.setTimeout(() => void aggiorna(), 0)

    const alRitorno = () => {
      if (document.visibilityState === 'visible') void aggiorna()
    }
    // Il rientro in primo piano è frenato: non più di un giro ogni 30 secondi.
    const alRientro = () => {
      const ultimo = ultimoGiroRiuscito.current
      if (ultimo !== null && Date.now() - ultimo < MINIMO_RIENTRO_MS) return
      alRitorno()
    }
    const ogniTanto = window.setInterval(() => {
      if (document.visibilityState === 'visible') void aggiorna()
    }, intervalloMs)
    window.addEventListener('online', alRitorno)
    document.addEventListener('visibilitychange', alRientro)
    return () => {
      attivo = false
      window.clearTimeout(avvio)
      window.clearInterval(ogniTanto)
      window.removeEventListener('online', alRitorno)
      document.removeEventListener('visibilitychange', alRientro)
    }
  }, [aggiorna, db, intervalloMs])

  // Tornata la rete con l'accesso scaduto, il primo giro può partire prima del rinnovo e non riuscire (dopo un
  // tentativo fallito la libreria aspetta un minuto): si riprova appena l'accesso è di nuovo valido.
  useEffect(
    () =>
      servizio.quandoRinnova(() => {
        if (inCorso.current) rinnovatoDurante.current = true
        else if (daRiprovare.current) void aggiorna()
      }),
    [servizio, aggiorna],
  )

  const stato = useMemo<StatoSincronizzazione>(
    () => ({ fase, ultima, appObsoleta }),
    [fase, ultima, appObsoleta],
  )
  const valore = useMemo(
    () => ({ stato, db, aggiorna, modificato }),
    [stato, db, aggiorna, modificato],
  )
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}
