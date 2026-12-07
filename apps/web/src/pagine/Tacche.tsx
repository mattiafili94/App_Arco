import { useId, useState } from 'react'
import {
  archiDallaStoria,
  calcolaMirini,
  DISCIPLINE_MIRINO,
  distanzeDaMostrare,
  distanzeMancantiPerCalcolo,
  DIVISIONI,
  ETICHETTE_DISCIPLINA_MIRINO,
  formattaValoreTacca,
  leggiValoreTacca,
  nomeDivisione,
  POSIZIONI_MIRINO,
  tacheCampagna,
  type DisciplinaMirino,
  type TaccaFuoriCurva,
} from '@arco/shared'
import { useAtletaCorrente } from '../accesso/contesto'
import { usePosizioniMirino, useTacche } from '../allenamento/dati'
import { useInvioDifferito } from '../allenamento/invioDifferito'
import { salvaMiriniCalcolati, salvaPosizioneMirino, salvaTacca } from '../allenamento/scrittura'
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

/**
 * Una distanza: il campo con il valore scritto a mano (modifica sul posto). In campagna, accanto al campo il valore
 * calcolato da "Calcola mirini" in sola lettura ("4,30 calcolata"); sotto l'etichetta "Fuori curva" (scritta a mano
 * ma lontana dalla curva) o la stima delle distanze in mezzo.
 */
function CampoTacca({
  atletaId,
  divisione,
  disciplina,
  distanza,
  tacca,
  stimata,
  fuoriCurva,
}: {
  atletaId: string
  divisione: string
  disciplina: DisciplinaMirino
  distanza: number
  tacca: TaccaSalvata | undefined
  /** Il valore calcolato in mezzo a due tacche scritte (solo campagna). */
  stimata: number | null
  /** Con più di tre tacche scritte: questa dista dalla curva più della soglia. */
  fuoriCurva: TaccaFuoriCurva | null
}) {
  const { db } = useSincronizzazione()
  const programmaInvio = useInvioDifferito()
  // Una tacca calcolata non va nel campo (Mattia, 7/12/2026): il campo resta per la tacca vera e il valore
  // calcolato si legge accanto, in sola lettura.
  const calcolata = tacca && !tacca.eliminata && tacca.calcolata ? tacca : undefined
  const salvato =
    tacca && !tacca.eliminata && !tacca.calcolata ? formattaValoreTacca(tacca.valore) : ''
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
  // Sotto l'etichetta una sola scritta alla volta: fuori curva o stimata (la stimata solo se non c'è la calcolata).
  let suggerimento: string | undefined
  if (fuoriCurva)
    suggerimento = `Fuori curva: attesa circa ${formattaValoreTacca(fuoriCurva.atteso)}. Controllala`
  else if (!calcolata && stimata !== null && testo.trim() === '')
    suggerimento = `Stimata: ${formattaValoreTacca(stimata)}`
  // In campagna sempre una stringa (anche vuota): il campo non cambia posto e non perde il fuoco mentre si scrive.
  const accanto =
    disciplina !== 'campagna'
      ? undefined
      : calcolata
        ? `${formattaValoreTacca(calcolata.valore)} calcolata`
        : ''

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
      accanto={accanto}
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
      ? tacheCampagna(proprie.filter((t) => !t.calcolata))
          .filter((v) => v.stimata)
          .map((v) => [v.distanza, v.valore] as const)
      : [],
  )
  const titolo = ETICHETTE_DISCIPLINA_MIRINO[disciplina]
  // Campagna: "Calcola mirini" parte solo dalle tacche scritte a mano (non quelle già calcolate).
  const scritte = proprie.filter((t) => !t.calcolata)
  const mancanti = distanzeMancantiPerCalcolo(scritte)
  const fuoriCurva = new Map(
    (mancanti.length === 0 ? (calcolaMirini(scritte)?.fuoriCurva ?? []) : []).map(
      (f) => [f.distanza, f] as const,
    ),
  )
  const idEsito = useId()
  const [esito, setEsito] = useState<string | null>(null)
  const calcola = () => {
    void salvaMiriniCalcolati(db, atletaId, divisione).then((salvate) => {
      if (salvate === null) return
      setEsito(
        salvate === 0
          ? 'Niente da aggiornare.'
          : salvate === 1
            ? 'Calcolata 1 tacca.'
            : `Calcolate ${salvate} tacche.`,
      )
      if (salvate > 0) programmaInvio()
    })
  }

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
          Scrivi le tacche che conosci, almeno a 10, 30 e 60 m: con «Calcola mirini» le altre si
          calcolano e compaiono accanto al campo vuoto, segnate «calcolata». Le tue non si toccano
          mai.
        </p>
      )}
      {disciplina === 'campagna' && (
        <div className={styles.calcola}>
          <Button
            variant="secondary"
            disabled={mancanti.length > 0}
            aria-describedby={idEsito}
            onClick={calcola}
          >
            Calcola mirini
          </Button>
          <p id={idEsito} role="status" className={`type-caption ${styles.nota}`}>
            {mancanti.length > 0 ? 'Scrivi almeno le tacche a 10, 30 e 60 m' : esito}
          </p>
        </div>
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
            fuoriCurva={fuoriCurva.get(d) ?? null}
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
