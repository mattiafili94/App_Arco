import { useState } from 'react'
import {
  notaVolee,
  type RiepilogoSimulazione,
  type Simulazione,
  type unitaDiTiro,
} from '@arco/shared'
import { Casella } from './Casella'
import { metri } from './metri'
import { NotaVolee } from './NotaVolee'
import styles from './Simulazione.module.css'

/** Tutte le volée già tirate, prova per prova: frecce (da correggere), totali e nota. */
export function ElencoVolee({
  simulazione: s,
  riepilogo: r,
  unita,
  selezionata,
  onScegli,
  solaLettura,
  onSalvaNota,
}: {
  simulazione: Simulazione
  riepilogo: RiepilogoSimulazione
  unita: ReturnType<typeof unitaDiTiro>
  selezionata: number | null
  onScegli(indice: number): void
  solaLettura: boolean
  onSalvaNota(indice: number, testo: string): void
}) {
  const [notaAperta, setNotaAperta] = useState<number | null>(null)
  return (
    <section className={styles.elenco} aria-label={`Tutte le ${unita.plurale}`}>
      {r.prove.map((p, i) => {
        const prima = r.prove.slice(0, i).reduce((t, x) => t + x.prova.frecceTotali, 0)
        const voleePrima = r.prove
          .slice(0, i)
          .reduce((t, x) => t + x.prova.frecceTotali / x.prova.frecceVolee, 0)
        let progressivo = 0
        return (
          <div key={i}>
            <h2 className={`type-label ${styles.titolo}`}>
              {r.prove.length > 1 ? `Prova ${i + 1}${metri(p.prova.distanza)}` : unita.maiuscolo}
            </h2>
            <ol
              className={styles.listaVolee}
              aria-label={`${unita.maiuscolo}${r.prove.length > 1 ? ` della prova ${i + 1}` : ''}`}
            >
              {p.volee.map((v, j) => {
                progressivo += v.totale
                const indiceVolee = voleePrima + j
                const nota = notaVolee(s, indiceVolee)
                return (
                  <li key={j} className={styles.voleeRiga}>
                    <div className={styles.testata}>
                      <span className={styles.numero}>
                        {unita.maiuscolo} {j + 1}
                      </span>
                      <span className={styles.totali}>
                        {`${unita.maiuscolo} ${v.totale} · Totale ${progressivo}`}
                      </span>
                      {!solaLettura && (
                        <button
                          type="button"
                          className={styles.pulsanteNota}
                          aria-expanded={notaAperta === indiceVolee}
                          onClick={() =>
                            setNotaAperta(notaAperta === indiceVolee ? null : indiceVolee)
                          }
                        >
                          <span className="visually-hidden">{`Nota della ${unita.minuscolo} ${j + 1}: `}</span>{' '}
                          {nota === '' ? 'Aggiungi' : 'Modifica'}
                        </button>
                      )}
                    </div>
                    <div className={styles.frecce}>
                      {v.frecce.map((valore, k) => {
                        const indice = prima + j * p.prova.frecceVolee + k
                        return (
                          <Casella
                            key={k}
                            valore={valore}
                            indice={indice}
                            selezionata={selezionata === indice}
                            onScegli={onScegli}
                            solaLettura={solaLettura}
                            etichetta={`Freccia ${k + 1} della ${unita.minuscolo} ${j + 1}`}
                          />
                        )
                      })}
                    </div>
                    {notaAperta === indiceVolee ? (
                      <NotaVolee
                        indice={indiceVolee}
                        testo={nota}
                        etichetta={`Nota della ${unita.minuscolo} ${j + 1}`}
                        onSalva={onSalvaNota}
                      />
                    ) : (
                      nota !== '' && (
                        <p className={styles.testoNota}>
                          <span className="visually-hidden">{`Nota della ${unita.minuscolo} ${j + 1}: `}</span>
                          {nota}
                        </p>
                      )
                    )}
                  </li>
                )
              })}
            </ol>
          </div>
        )
      })}
    </section>
  )
}
