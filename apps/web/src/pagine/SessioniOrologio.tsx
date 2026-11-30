import { useState, type FormEvent } from 'react'
import { Navigate, useParams } from 'react-router'
import {
  etichettaGiorno,
  FRECCE_SESSIONE_MAX,
  frecceDellOrologio,
  leggiFrecceSessione,
  nomeDivisione,
  sessioneCorreggibile,
  sessioniVisibili,
} from '@arco/shared'
import { useSessioniFrecceGiorno } from '../allenamento/dati'
import { correggiSessione, type CampiSessione } from '../allenamento/scrittura'
import { Button } from '../componenti/Button'
import { Field } from '../componenti/Field'
import { Notice } from '../componenti/Notice'
import { PageHeader } from '../componenti/PageHeader'
import { oggi as oggiIn } from '../gare/dati'
import { useSincronizzazione } from '../sync/contesto'
import type { SessioneSalvata } from '../sync/righe'
import styles from './SessioniOrologio.module.css'

const RE_GIORNO = /^\d{4}-\d{2}-\d{2}$/

const ora = (istante: string) =>
  new Date(istante).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

const quante = (frecce: number) => `${frecce} ${frecce === 1 ? 'freccia' : 'frecce'}`

/** Una sessione: com'è, e (se è chiusa) "Modifica" ed "Elimina". */
function Sessione({ sessione, oggi }: { sessione: SessioneSalvata; oggi: string }) {
  const { db, modificato } = useSincronizzazione()
  const [azione, setAzione] = useState<'modifica' | 'elimina' | null>(null)
  const [testo, setTesto] = useState('')
  const inizio = ora(sessione.iniziata_il)
  const frecce = leggiFrecceSessione(testo)

  const salva = async (campi: CampiSessione) => {
    await correggiSessione(db, sessione.id, campi)
    setAzione(null)
    modificato()
  }

  const conferma = (e: FormEvent) => {
    e.preventDefault()
    if (frecce !== null) void salva({ frecce })
  }

  return (
    <li className={styles.sessione}>
      <h2 className={styles.titolo}>
        {inizio} · {nomeDivisione(sessione.arco)}
      </h2>
      <p className={styles.frecce}>{quante(sessione.frecce)}</p>
      {sessione.da_inviare === 1 && (
        <p className={`type-caption ${styles.nota}`}>
          Salvato sul telefono. Si invia al server appena c’è la rete.
        </p>
      )}
      {!sessioneCorreggibile(sessione, oggi) ? (
        <p className={`type-caption ${styles.nota}`}>
          In corso sull’orologio: si corregge dopo averla chiusa.
        </p>
      ) : azione === 'modifica' ? (
        <form className={styles.modulo} onSubmit={conferma} noValidate>
          <Field
            label="Frecce di questa sessione"
            inputMode="numeric"
            autoComplete="off"
            value={testo}
            error={frecce === null ? `Scrivi un numero da 0 a ${FRECCE_SESSIONE_MAX}.` : undefined}
            onChange={(e) => setTesto(e.target.value)}
          />
          <div className={styles.azioni}>
            <Button type="submit" variant="primary">
              Salva
            </Button>
            <Button variant="text" onClick={() => setAzione(null)}>
              Annulla
            </Button>
          </div>
        </form>
      ) : azione === 'elimina' ? (
        <>
          <Notice status="warning">
            La sessione delle {inizio} ({quante(sessione.frecce)}) non conterà più. Non si può
            annullare.
          </Notice>
          <div className={styles.azioni}>
            <Button variant="destructive" onClick={() => void salva({ eliminata: true })}>
              Elimina la sessione
            </Button>
            <Button variant="text" onClick={() => setAzione(null)}>
              Annulla
            </Button>
          </div>
        </>
      ) : (
        <div className={styles.azioni}>
          <Button
            aria-label={`Modifica la sessione delle ${inizio}`}
            onClick={() => {
              setTesto(String(sessione.frecce))
              setAzione('modifica')
            }}
          >
            Modifica
          </Button>
          <Button
            variant="destructive"
            aria-label={`Elimina la sessione delle ${inizio}`}
            onClick={() => setAzione('elimina')}
          >
            Elimina
          </Button>
        </div>
      )}
    </li>
  )
}

/**
 * Le sessioni del contafrecce di un giorno (`/allenamento/AAAA-MM-GG/orologio`): restano separate, con il totale in
 * alto. Quelle chiuse si modificano o si eliminano; quelle aperte si guardano soltanto.
 */
export function SessioniOrologioPagina() {
  const { giorno = '' } = useParams()
  const valido = RE_GIORNO.test(giorno) && !Number.isNaN(Date.parse(giorno))
  const tutte = useSessioniFrecceGiorno(valido ? giorno : '1970-01-01')
  if (!valido) return <Navigate to="/allenamento" replace />
  const oggi = oggiIn()
  const sessioni = sessioniVisibili(tutte ?? [])

  return (
    <>
      <PageHeader
        title="Dall’orologio"
        back={{ label: 'Giorno', href: `/allenamento/${giorno}` }}
        description={etichettaGiorno(giorno, Number(oggi.slice(0, 4)))}
      />
      {tutte !== undefined && (
        <div className={styles.pagina}>
          <p className={styles.totale} aria-live="polite">
            Dall’orologio{giorno === oggi ? ' oggi' : ''}: {quante(frecceDellOrologio(sessioni))}
          </p>
          {sessioni.length === 0 ? (
            <p>Nessuna sessione dell’orologio in questo giorno.</p>
          ) : (
            <ul className={styles.elenco} aria-label="Sessioni">
              {sessioni.map((s) => (
                <Sessione key={s.id} sessione={s} oggi={oggi} />
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  )
}
