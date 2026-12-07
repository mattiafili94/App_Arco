import { useState } from 'react'
import {
  archiDallaStoria,
  DISCIPLINE_MIRINO,
  distanzeDaMostrare,
  DIVISIONI,
  ETICHETTE_DISCIPLINA_MIRINO,
  formattaValoreTacca,
  leggiValoreTacca,
  nomeDivisione,
  POSIZIONI_MIRINO,
  tacheCampagna,
  type DisciplinaMirino,
} from '@arco/shared'
import { useAtletaCorrente } from '../accesso/contesto'
import { usePosizioniMirino, useTacche } from '../allenamento/dati'
import { useInvioDifferito } from '../allenamento/invioDifferito'
import { salvaPosizioneMirino, salvaTacca } from '../allenamento/scrittura'
import { useAtleta, usePartecipazioniDi } from '../atleti/dati'
import { Button } from '../componenti/Button'
import { EmptyState } from '../componenti/EmptyState'
import { Field } from '../componenti/Field'
import { PageHeader } from '../componenti/PageHeader'
import { Scelte } from '../componenti/Scelte'
import { Select } from '../componenti/Select'
import { oggi as oggiIn, useGare } from '../gare/dati'
import { useSincronizzazione } from '../sync/contesto'
import type { PosizioneSalvata, TaccaSalvata } from '../sync/righe'
import styles from './Tacche.module.css'

/** Una distanza: il campo con il valore (modifica sul posto) e, in campagna, la stima delle distanze in mezzo. */
function CampoTacca({
  atletaId,
  divisione,
  disciplina,
  distanza,
  tacca,
  stimata,
}: {
  atletaId: string
  divisione: string
  disciplina: DisciplinaMirino
  distanza: number
  tacca: TaccaSalvata | undefined
  /** Il valore calcolato in mezzo a due tacche scritte (solo campagna). */
  stimata: number | null
}) {
  const { db } = useSincronizzazione()
  const programmaInvio = useInvioDifferito()
  const salvato = tacca && !tacca.eliminata ? formattaValoreTacca(tacca.valore) : ''
  const daInviare = tacca?.da_inviare === 1
  const [testo, setTesto] = useState(salvato)
  const [visto, setVisto] = useState(salvato)
  const valore = leggiValoreTacca(testo)
  // Quando il valore arriva (o cambia) dal server e sul telefono non ci sono modifiche in sospeso, il campo lo
  // adotta; se è quello che c'è già scritto (con altra forma: "4" e "4,00") il testo resta com'è.
  if (salvato !== visto) {
    setVisto(salvato)
    const scritto = valore === null ? '' : formattaValoreTacca(valore)
    if (!daInviare && salvato !== scritto) setTesto(salvato)
  }
  const errore =
    testo.trim() !== '' && valore === null
      ? 'Scrivi un numero da 0 a 999,99, con al massimo due decimali.'
      : undefined
  const suggerimento =
    stimata !== null && testo.trim() === '' ? `Stimata: ${formattaValoreTacca(stimata)}` : undefined

  const cambia = (nuovo: string) => {
    setTesto(nuovo)
    const n = leggiValoreTacca(nuovo)
    if (nuovo.trim() !== '' && n === null) return
    void salvaTacca(db, atletaId, divisione, disciplina, distanza, { valore: n }).then(
      (cambiata) => {
        if (cambiata) programmaInvio()
      },
    )
  }

  return (
    <Field
      label={`${distanza} m`}
      hint={suggerimento}
      inputMode="decimal"
      autoComplete="off"
      value={testo}
      error={errore}
      onChange={(e) => cambia(e.target.value)}
    />
  )
}

/** Una disciplina di un arco: la posizione del mirino e le distanze. */
function Disciplina({
  atletaId,
  divisione,
  disciplina,
  classe,
  tacche,
  posizione,
}: {
  atletaId: string
  divisione: string
  disciplina: DisciplinaMirino
  classe: string | null
  tacche: readonly TaccaSalvata[]
  posizione: PosizioneSalvata | undefined
}) {
  const { db } = useSincronizzazione()
  const programmaInvio = useInvioDifferito()
  const proprie = tacche.filter(
    (t) => t.divisione === divisione && t.disciplina === disciplina && !t.eliminata,
  )
  const distanze = distanzeDaMostrare(disciplina, divisione, classe)
  const stime = new Map(
    disciplina === 'campagna'
      ? tacheCampagna(proprie)
          .filter((v) => v.stimata)
          .map((v) => [v.distanza, v.valore] as const)
      : [],
  )
  const titolo = ETICHETTE_DISCIPLINA_MIRINO[disciplina]

  return (
    <section className={styles.disciplina}>
      <h2 className={`type-section-heading ${styles.titolo}`}>{titolo}</h2>
      <Select
        label="Posizione del mirino"
        valore={
          posizione?.posizione === null || posizione === undefined
            ? ''
            : String(posizione.posizione)
        }
        opzioni={[
          { valore: '', etichetta: 'Non impostata' },
          ...POSIZIONI_MIRINO.map((p) => ({ valore: String(p), etichetta: String(p) })),
        ]}
        onChange={(v) => {
          void salvaPosizioneMirino(
            db,
            atletaId,
            divisione,
            disciplina,
            v === '' ? null : Number(v),
          ).then((cambiata) => {
            if (cambiata) programmaInvio()
          })
        }}
      />
      {disciplina === 'campagna' && (
        <p className={`type-caption ${styles.nota}`}>
          Scrivi le tacche che conosci (per esempio ogni 5 m): quelle in mezzo si calcolano da sole
          e sono segnate come stimate.
        </p>
      )}
      <div className={styles.distanze}>
        {distanze.map((d) => (
          <CampoTacca
            key={`${divisione}-${disciplina}-${d}`}
            atletaId={atletaId}
            divisione={divisione}
            disciplina={disciplina}
            distanza={d}
            tacca={proprie.find((t) => t.distanza === d)}
            stimata={stime.get(d) ?? null}
          />
        ))}
      </div>
    </section>
  )
}

/**
 * Le tacche del mirino dell'atleta: si sceglie l'arco (quelli dello storico delle ultime stagioni, più
 * "Aggiungi arco") e per ogni disciplina la posizione del mirino e il valore a ogni distanza. Ogni modifica si
 * salva subito sul telefono e parte al server dopo; funziona anche offline.
 */
export function Tacche() {
  const io = useAtletaCorrente()
  const atleta = useAtleta(io.id)
  const tacche = useTacche(io.id)
  const posizioni = usePosizioniMirino(io.id)
  const partecipazioni = usePartecipazioniDi(io.id)
  const gare = useGare()
  const [aggiunti, setAggiunti] = useState<string[]>([])
  const [scelto, setScelto] = useState<string | null>(null)
  const [daAggiungere, setDaAggiungere] = useState('')

  const intestazione = (
    <PageHeader
      title="Tacche del mirino"
      back={{ label: 'Allenamento', href: '/allenamento' }}
      description="Le tue tacche per arco, disciplina e distanza, anche in gara e senza rete."
    />
  )
  if (!tacche || !posizioni || !partecipazioni || !gare || atleta === undefined) return intestazione

  const storia = archiDallaStoria(partecipazioni, gare, oggiIn())
  const salvati = [...tacche.map((t) => t.divisione), ...posizioni.map((p) => p.divisione)]
  const archi = [...new Set([...storia, ...salvati, ...aggiunti])]
  const arco = scelto && archi.includes(scelto) ? scelto : (archi[0] ?? null)
  const mancanti = Object.keys(DIVISIONI).filter((d) => !archi.includes(d))
  const aggiungi = (codice: string) => {
    setAggiunti([...aggiunti, codice])
    setScelto(codice)
    setDaAggiungere('')
  }

  return (
    <>
      {intestazione}
      <div className={styles.pagina}>
        {arco === null ? (
          <EmptyState
            title="Nessun arco"
            description="Non ci sono gare recenti nel tuo storico: aggiungi l'arco di cui vuoi scrivere le tacche."
          />
        ) : (
          <>
            <Scelte
              label="Arco"
              opzioni={archi.map((a) => ({ valore: a, etichetta: nomeDivisione(a) }))}
              valore={arco}
              onChange={setScelto}
            />
            {DISCIPLINE_MIRINO.map((d) => (
              <Disciplina
                key={`${arco}-${d}`}
                atletaId={io.id}
                divisione={arco}
                disciplina={d}
                classe={atleta?.classe ?? null}
                tacche={tacche}
                posizione={posizioni.find((p) => p.divisione === arco && p.disciplina === d)}
              />
            ))}
          </>
        )}
        {mancanti.length > 0 && (
          <div className={styles.aggiungi}>
            <Select
              label="Aggiungi arco"
              valore={daAggiungere}
              opzioni={[
                { valore: '', etichetta: 'Scegli un arco' },
                ...mancanti.map((d) => ({ valore: d, etichetta: nomeDivisione(d) })),
              ]}
              onChange={setDaAggiungere}
            />
            <Button
              variant="secondary"
              disabled={daAggiungere === ''}
              onClick={() => aggiungi(daAggiungere)}
            >
              Aggiungi arco
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
