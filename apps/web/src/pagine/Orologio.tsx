import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import {
  descriviLettura,
  LUNGHEZZA_CODICE_OROLOGIO,
  pulisciCodiceOrologio,
  type Orologio,
} from '@arco/shared'
import { useAccesso } from '../accesso/contesto'
import { Button } from '../componenti/Button'
import { Field } from '../componenti/Field'
import { ListRow } from '../componenti/List'
import { Notice } from '../componenti/Notice'
import { PageHeader } from '../componenti/PageHeader'
import { useAzione } from '../stato/useAzione'
import { useOnline } from '../stato/useOnline'
import styles from './Orologio.module.css'
import { LINK_STORE_GARMIN } from './storeGarmin'

const CODICE_INCOMPLETO = `Il codice ha ${LUNGHEZZA_CODICE_OROLOGIO} caratteri.`
const CODICE_RIFIUTATO = 'Codice sbagliato o scaduto. Sull’orologio chiedi un codice nuovo.'

/**
 * Impostazioni → Orologio: collegare un orologio con il codice che mostra, vedere quelli collegati e
 * scollegarli. Solo online: niente copia sul telefono, sono dati che si usano solo con la rete.
 */
export function OrologioPagina() {
  const stato = useLocation().state as unknown
  const { servizio } = useAccesso()
  const online = useOnline()
  const [codice, setCodice] = useState('')
  const [erroreCodice, setErroreCodice] = useState<string>()
  const [esito, setEsito] = useState<string | null>(null)
  const [orologi, setOrologi] = useState<Orologio[] | null>(null)
  const [erroreElenco, setErroreElenco] = useState<string | null>(null)
  const [richiesta, setRichiesta] = useState(0)
  /** L'orologio di cui si sta chiedendo conferma prima di scollegarlo. */
  const [daScollegare, setDaScollegare] = useState<string | null>(null)
  /** L'orologio per cui "Scollega" non è riuscito: l'errore si vede solo accanto a lui. */
  const [nonScollegato, setNonScollegato] = useState<string | null>(null)
  const collegamento = useAzione()
  const scollegamento = useAzione()

  useEffect(() => {
    if (!online) return
    let attiva = true
    servizio.mieiOrologi().then(
      (elenco) => {
        if (!attiva) return
        setOrologi(elenco)
        setErroreElenco(null)
      },
      (e: Error) => {
        if (attiva) setErroreElenco(e.message)
      },
    )
    return () => {
      attiva = false
    }
  }, [servizio, online, richiesta])

  const ricarica = useCallback(() => setRichiesta((n) => n + 1), [])

  const collega = async (evento: FormEvent) => {
    evento.preventDefault()
    setEsito(null)
    if (codice.length < LUNGHEZZA_CODICE_OROLOGIO) {
      setErroreCodice(CODICE_INCOMPLETO)
      return
    }
    const r = await collegamento.esegui(() => servizio.collegaOrologio(codice))
    if (!r?.ok) return
    if (!r.valore) {
      setErroreCodice(CODICE_RIFIUTATO)
      return
    }
    setCodice('')
    setEsito('Orologio collegato.')
    ricarica()
  }

  const scollega = async (orologio: Orologio) => {
    setEsito(null)
    setNonScollegato(null)
    const r = await scollegamento.esegui(() => servizio.scollegaOrologio(orologio.id))
    if (!r) return
    if (!r.ok) {
      setNonScollegato(orologio.id)
      return
    }
    setDaScollegare(null)
    setOrologi((elenco) => elenco?.filter((o) => o.id !== orologio.id) ?? null)
    setEsito(`${orologio.nome} scollegato.`)
    ricarica()
  }

  return (
    <>
      <PageHeader
        title="Orologio"
        back={{ label: 'Impostazioni', href: '/impostazioni', state: stato }}
      />
      <div className={styles.pagina}>
        <section className={styles.sezione} aria-labelledby="titolo-installare">
          <h2 id="titolo-installare" className="type-section-heading">
            Come installare
          </h2>
          {!LINK_STORE_GARMIN && (
            <p className={styles.aiuto}>App per l’orologio: in arrivo sul Connect IQ Store.</p>
          )}
          <ol className={styles.passi}>
            <li>Sul telefono apri Garmin Connect, poi Connect IQ Store.</li>
            <li>Cerca “Arcieri Eugubini” e premi Installa.</li>
            <li>Apri l’app sull’orologio e scrivi qui sotto il codice che mostra.</li>
          </ol>
          {LINK_STORE_GARMIN && (
            <ListRow label="Apri la pagina nello store" href={LINK_STORE_GARMIN} esterno />
          )}
        </section>

        {!online && (
          <Notice status="info">
            Serve la rete per vedere, collegare e scollegare gli orologi.
          </Notice>
        )}

        <form className={styles.sezione} onSubmit={(e) => void collega(e)} noValidate>
          <Field
            label="Codice mostrato sull’orologio"
            hint={`${LUNGHEZZA_CODICE_OROLOGIO} caratteri, vale 10 minuti.`}
            error={erroreCodice}
            value={codice}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            disabled={!online}
            onChange={(e) => {
              setCodice(pulisciCodiceOrologio(e.target.value))
              setErroreCodice(undefined)
            }}
          />
          <div>
            <Button
              variant="primary"
              type="submit"
              loading={collegamento.occupato}
              disabled={!online}
            >
              Collega
            </Button>
          </div>
          {collegamento.errore && <Notice status="error">{collegamento.errore}</Notice>}
        </form>

        {esito && <Notice status="success">{esito}</Notice>}

        {/* Senza rete l'elenco non si può chiedere: si mostra solo se era già arrivato. */}
        <section
          className={styles.sezione}
          aria-labelledby="titolo-orologi"
          hidden={!online && orologi === null}
        >
          <h2 id="titolo-orologi" className="type-section-heading">
            Orologi collegati
          </h2>
          {erroreElenco && online && (
            <>
              <Notice status="error">{erroreElenco}</Notice>
              <div>
                <Button onClick={ricarica}>Riprova</Button>
              </div>
            </>
          )}
          {orologi === null && !erroreElenco && online && <p>Carico gli orologi…</p>}
          {orologi?.length === 0 && <p>Nessun orologio collegato.</p>}
          {orologi && orologi.length > 0 && (
            <ul className={styles.elenco}>
              {orologi.map((o) => (
                <li key={o.id} className={styles.orologio}>
                  <h3 className={styles.nome}>{o.nome}</h3>
                  <p className={`type-caption ${styles.quando}`}>
                    Collegato: {descriviLettura(o.collegato_il)}
                  </p>
                  <p className={`type-caption ${styles.quando}`}>
                    Usato l’ultima volta: {o.usato_il ? descriviLettura(o.usato_il) : 'mai'}
                  </p>
                  {daScollegare === o.id ? (
                    <>
                      <Notice status="warning">
                        {o.nome} smette subito di mandare dati. Per usarlo di nuovo dovrai
                        ricollegarlo con un codice nuovo.
                      </Notice>
                      {nonScollegato === o.id && scollegamento.errore && (
                        <Notice status="error">{scollegamento.errore}</Notice>
                      )}
                      <div className={styles.azioni}>
                        <Button
                          variant="destructive"
                          loading={scollegamento.occupato}
                          disabled={!online}
                          onClick={() => void scollega(o)}
                        >
                          Scollega {o.nome}
                        </Button>
                        <Button
                          variant="text"
                          onClick={() => {
                            setDaScollegare(null)
                            setNonScollegato(null)
                          }}
                        >
                          Annulla
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div>
                      <Button
                        variant="destructive"
                        disabled={!online}
                        onClick={() => setDaScollegare(o.id)}
                      >
                        Scollega
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
