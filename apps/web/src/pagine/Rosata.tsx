import { useId, useState } from 'react'
import { Target } from 'lucide-react'
import {
  aggiungiGiorni,
  cmConVirgola,
  formattaDate,
  rosateNelTempo,
  type GruppoRosata,
  type Simulazione,
} from '@arco/shared'
import { useSimulazioniAtleta } from '../allenamento/dati'
import { BersaglioTocco, type PuntoSuBersaglio } from '../componenti/BersaglioTocco'
import { EmptyState } from '../componenti/EmptyState'
import { GraficoAndamento, type PuntoGrafico } from '../componenti/GraficoAndamento'
import { ListGroup, ListRow } from '../componenti/List'
import { PageHeader } from '../componenti/PageHeader'
import { Select } from '../componenti/Select'
import { oggi as oggiIn } from '../gare/dati'
import styles from './Rosata.module.css'

const ULTIMI_GIORNI = '30'
const SEMPRE = 'tutto'

const cm = (n: number) => cmConVirgola(n)

/** Gli estremi del periodo scelto ("30", un anno, "tutto") come giorni "AAAA-MM-GG". */
function estremi(periodo: string, oggi: string): [string | null, string | null] {
  if (periodo === SEMPRE) return [null, null]
  if (periodo === ULTIMI_GIORNI) return [aggiungiGiorni(oggi, -29), oggi]
  return [`${periodo}-01-01`, `${periodo}-12-31`]
}

/** Una prova: tutte le frecce del periodo con il centro, i numeri e come cambia la larghezza simulazione per simulazione. */
function GruppoProva({ gruppo }: { gruppo: GruppoRosata }) {
  const titoloId = useId()
  const punti: PuntoSuBersaglio[] = gruppo.posizioni.map((posizione, i) => ({
    posizione,
    etichetta: `Freccia ${i + 1} del periodo`,
    stato: 'prima',
  }))
  const grafico: PuntoGrafico[] = gruppo.righe.map((r) => ({
    id: r.id,
    data: r.giorno,
    valore: Math.round(r.rosata.larghezzaCm * 10) / 10,
    descrizione: `${formattaDate(r.giorno, r.giorno)}${r.prova > 0 ? ` · prova ${r.prova + 1}` : ''} · ${r.rosata.frase.toLowerCase()}`,
    provvisorio: false,
  }))
  const { insieme } = gruppo

  return (
    <section className={styles.sezione} aria-labelledby={titoloId}>
      <h2 id={titoloId} className={`type-label ${styles.titolo}`}>
        {gruppo.nome}
      </h2>
      <div className={styles.riquadro}>
        <BersaglioTocco
          bersaglio={gruppo.bersaglio}
          compound={false}
          punti={punti}
          centro={{
            posizione: insieme.centro,
            etichetta: `Centro della rosata: ${insieme.frase.replace('In media ', '')}`,
          }}
          etichetta={`Bersaglio con le ${punti.length} frecce del periodo e il centro della rosata`}
        />
        <p className={`type-caption ${styles.legenda}`}>
          I punti sono le frecce, il rombo è il centro della rosata.
        </p>
      </div>
      <ListGroup title="Tutte le frecce insieme">
        <ListRow
          label="Centro"
          value={`${cm(insieme.distanzaCm)} cm`}
          description={insieme.frase}
        />
        <ListRow
          label="Larghezza"
          value={`${cm(insieme.larghezzaCm)} cm`}
          description={`${insieme.frecce} frecce in ${gruppo.righe.length === 1 ? '1 simulazione' : `${gruppo.righe.length} simulazioni`}`}
        />
      </ListGroup>
      {grafico.length > 1 && (
        <div className={styles.riquadro}>
          <h3 className={`type-label ${styles.titolo}`}>Larghezza della rosata nel tempo (cm)</h3>
          <div className={styles.grafico}>
            <GraficoAndamento
              punti={grafico}
              titolo={`Larghezza della rosata, ${gruppo.nome}`}
              unita="cm"
              formato={(v) => cm(v)}
            />
          </div>
          <details className={styles.tabella}>
            <summary>Mostra come tabella</summary>
            <table>
              <caption className="visually-hidden">Larghezza della rosata, {gruppo.nome}</caption>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Larghezza</th>
                  <th scope="col">Centro</th>
                </tr>
              </thead>
              <tbody>
                {gruppo.righe.map((r) => (
                  <tr key={r.id}>
                    <td>{formattaDate(r.giorno, r.giorno)}</td>
                    <td>{cm(r.rosata.larghezzaCm)} cm</td>
                    <td>{r.rosata.frase.replace('In media ', '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </div>
      )}
    </section>
  )
}

/** Le rosate di un elenco di simulazioni nel periodo scelto: la schermata è tutta qui, anche offline. */
export function RosataDelPeriodo({ simulazioni }: { simulazioni: readonly Simulazione[] }) {
  const oggi = oggiIn()
  const [periodo, setPeriodo] = useState(ULTIMI_GIORNI)
  const anni = [...new Set(simulazioni.map((s) => s.giorno.slice(0, 4)))].sort().reverse()
  const [da, a] = estremi(periodo, oggi)
  const gruppi = rosateNelTempo(simulazioni, da, a)

  return (
    <div className={styles.pagina}>
      <Select
        label="Periodo"
        valore={periodo}
        onChange={setPeriodo}
        opzioni={[
          { valore: ULTIMI_GIORNI, etichetta: 'Ultimi 30 giorni' },
          ...anni.map((anno) => ({ valore: anno, etichetta: anno })),
          { valore: SEMPRE, etichetta: 'Tutto' },
        ]}
      />
      {gruppi.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Nessuna rosata in questo periodo"
          description="Servono almeno 6 frecce di una simulazione segnate toccando il bersaglio. Con il tastierino la posizione non si salva."
        />
      ) : (
        gruppi.map((g) => <GruppoProva key={g.chiave} gruppo={g} />)
      )}
    </div>
  )
}

/** La rosata dell'atleta collegato (`/allenamento/rosata`): dalle simulazioni sul telefono. */
export function Rosata() {
  const simulazioni = useSimulazioniAtleta()
  return (
    <>
      <PageHeader
        title="La mia rosata"
        back={{ label: 'Allenamento', href: '/allenamento' }}
        description="Dove arrivano le frecce e quanto sono vicine tra loro"
      />
      {simulazioni !== undefined && <RosataDelPeriodo simulazioni={simulazioni} />}
    </>
  )
}
