import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Target } from 'lucide-react'
import {
  allineaPosizioni,
  descriviTacche,
  tacchePerSimulazione,
  durataTiroMs,
  eBersaglioConAnelli,
  etichetteConteggi,
  haTimer,
  etichettaGiorno,
  nomeSimulazione,
  puntiFreccia,
  riepilogoSimulazione,
  statoTiro,
  unitaDiTiro,
  valoriAmmessi,
  type Posizione,
  type Simulazione,
  type ValoreFreccia,
} from '@arco/shared'
import { useAtletaCorrente } from '../accesso/contesto'
import { useSimulazione, useTacche } from '../allenamento/dati'
import { useInvioDifferito } from '../allenamento/invioDifferito'
import {
  annullaUltimaFreccia,
  correggiValore,
  eliminaSimulazione,
  inCorsoSullOrologio,
  salvaNotaVolee,
  segnaFreccia,
} from '../allenamento/simulazioni'
import { DoveSonoArrivate } from '../allenamento/simulazione/DoveSonoArrivate'
import { ElencoVolee } from '../allenamento/simulazione/ElencoVolee'
import { RiepilogoSimulazione } from '../allenamento/simulazione/RiepilogoSimulazione'
import { SegnaFrecce } from '../allenamento/simulazione/SegnaFrecce'
import { SullOrologio } from '../allenamento/simulazione/SullOrologio'
import { useModoSegnapunti } from '../allenamento/simulazione/useModoSegnapunti'
import { VoleeInCorso } from '../allenamento/simulazione/VoleeInCorso'
import stiliTacche from './Tacche.module.css'
import simulazioneStili from '../allenamento/simulazione/Simulazione.module.css'
import { Button } from '../componenti/Button'
import { EmptyState } from '../componenti/EmptyState'
import { Notice } from '../componenti/Notice'
import { PageHeader } from '../componenti/PageHeader'
import { PannelloTimer, PulsanteTimer } from '../componenti/TimerVolee'
import { useTimerVolee } from '../componenti/useTimerVolee'
import { oggi as oggiIn } from '../gare/dati'
import { useSincronizzazione } from '../sync/contesto'
import type { PuntoSuBersaglio } from '../componenti/BersaglioTocco'

function Tiro({
  simulazione: s,
  base,
  solaLettura,
}: {
  simulazione: Simulazione
  /** `/allenamento` o `/allenatore/:atleta`: da qui gli indirizzi del giorno. */
  base: string
  /** L'allenatore guarda la simulazione dell'atleta: niente tastierino, correzioni, note da scrivere. */
  solaLettura: boolean
}) {
  const { db } = useSincronizzazione()
  const vai = useNavigate()
  const programmaInvio = useInvioDifferito()
  const [selezionata, setSelezionata] = useState<number | null>(null)
  const [conferma, setConferma] = useState(false)
  const [modo, impostaModo] = useModoSegnapunti()
  // Il timer: il pulsante sta accanto al titolo, il riquadro con il tempo sotto (Mattia, 11/11/2026).
  const timer = useTimerVolee({ durataTiro: durataTiroMs(s.formato) })
  const annoCorrente = Number(oggiIn().slice(0, 4))
  // La tacca del mirino di questa distanza (e arco), se l'atleta l'ha scritta.
  const tacche = descriviTacche(tacchePerSimulazione(useTacche(s.atleta_id) ?? [], s))
  // Finché la segna l'orologio anche l'atleta la guarda soltanto.
  const sullOrologio = inCorsoSullOrologio(s)
  const soloGuardare = solaLettura || sullOrologio

  const r = riepilogoSimulazione(s)
  const stato = statoTiro(s)
  const valori = valoriAmmessi(s.bersaglio)
  const unita = unitaDiTiro(s.formato)
  // Il bersaglio da toccare esiste solo per indoor e outdoor; campagna e 3D hanno solo il tastierino.
  const conAnelli = eBersaglioConAnelli(s.bersaglio) ? s.bersaglio : null

  const premi = async (v: ValoreFreccia, posizione: Posizione | null = null) => {
    if (selezionata !== null) {
      await correggiValore(db, s.id, selezionata, v, posizione)
      setSelezionata(null)
    } else {
      await segnaFreccia(db, s.id, v, posizione)
    }
    programmaInvio()
  }
  const annulla = async () => {
    await annullaUltimaFreccia(db, s.id)
    setSelezionata(null)
    programmaInvio()
  }
  const salvaNota = (indice: number, testo: string) => {
    void salvaNotaVolee(db, s.id, indice, testo).then(programmaInvio)
  }
  const elimina = async () => {
    await eliminaSimulazione(db, s.id)
    programmaInvio()
    vai(`${base}/${s.giorno}`, { replace: true })
  }

  const provaInCorso = r.prove[stato.prova]!
  const voleeInCorso = provaInCorso.volee[stato.volee - 1]?.frecce ?? []
  // Indice della prima freccia della prova in corso dentro tutte le frecce della simulazione.
  const primaDellaProva = r.prove
    .slice(0, stato.prova)
    .reduce((t, p) => t + p.prova.frecceTotali, 0)
  const primaDellaVolee = primaDellaProva + (stato.volee - 1) * provaInCorso.prova.frecceVolee
  // Le frecce della prova in corso con la loro posizione (se segnate toccando il bersaglio).
  const posizioni = allineaPosizioni(s.posizioni, s.frecce.length)
  const puntiProva: PuntoSuBersaglio[] = s.frecce.flatMap((v, i) => {
    const pos = posizioni[i]
    const dentro = i >= primaDellaProva && i < primaDellaProva + provaInCorso.prova.frecceTotali
    if (!pos || !dentro) return []
    const inVolee = i >= primaDellaVolee && i < primaDellaVolee + provaInCorso.prova.frecceVolee
    return [
      { posizione: pos, etichetta: `Freccia ${i + 1}: ${v}`, stato: inVolee ? 'volee' : 'prima' },
    ]
  })
  if (selezionata !== null && posizioni[selezionata]) {
    puntiProva.push({
      posizione: posizioni[selezionata]!,
      etichetta: `Freccia ${selezionata + 1} da correggere`,
      stato: 'scelta',
    })
  }
  const totaleVolee = voleeInCorso.reduce((t, v) => t + puntiFreccia(v), 0)
  // A volée finita si passa alla successiva: il totale di quella appena tirata resta in vista.
  const precedente =
    voleeInCorso.length === 0 ? provaInCorso.volee[stato.volee - 2]?.totale : undefined

  const dove = stato.finita
    ? 'Tutte le frecce sono state segnate'
    : `${stato.prove > 1 ? `Prova ${stato.prova + 1} di ${stato.prove} · ` : ''}${stato.distanza === null ? '' : `${stato.distanza} m · `}${unita.maiuscolo} ${stato.volee} di ${stato.voleeTotali}`

  return (
    <>
      <PageHeader
        title={nomeSimulazione(s)}
        action={
          !soloGuardare && haTimer(s.formato) && !stato.finita ? (
            <PulsanteTimer timer={timer} />
          ) : undefined
        }
        back={{
          label: etichettaGiorno(s.giorno, annoCorrente),
          href: `${base}/${s.giorno}`,
        }}
        description={dove}
      />
      <div className={simulazioneStili.pagina}>
        {tacche !== '' && (
          <p className={`type-caption ${stiliTacche.tacca}`}>Tacca del mirino · {tacche}</p>
        )}
        {sullOrologio && <SullOrologio id={s.id} solaLettura={solaLettura} />}
        <PannelloTimer timer={timer} />
        <VoleeInCorso
          unita={unita}
          frecceVolee={provaInCorso.prova.frecceVolee}
          valori={voleeInCorso}
          primaDellaVolee={primaDellaVolee}
          numeroVolee={stato.volee}
          selezionata={selezionata}
          onScegli={setSelezionata}
          solaLettura={soloGuardare}
          testoTotali={`${unita.maiuscolo}: ${totaleVolee}${precedente === undefined ? '' : ` · ${unita.maiuscolo} precedente: ${precedente}`} · Totale: ${r.totale} · ${r.frecceSegnate} frecce su ${r.frecceTotali}`}
        />

        {selezionata !== null && (
          <Notice status="warning">
            Correggi la freccia {selezionata + 1}: tocca il valore giusto.{' '}
            <button
              type="button"
              className={simulazioneStili.testo}
              onClick={() => setSelezionata(null)}
            >
              Annulla la correzione
            </button>
          </Notice>
        )}

        {!soloGuardare && (
          <SegnaFrecce
            bersaglio={s.bersaglio}
            conAnelli={conAnelli}
            compound={s.compound ?? false}
            modo={modo}
            onModo={impostaModo}
            valori={valori}
            puntiProva={puntiProva}
            disabilitato={stato.finita && selezionata === null}
            nessunaFreccia={s.frecce.length === 0}
            onSegna={(v, posizione) => void premi(v, posizione ?? null)}
            onAnnulla={() => void annulla()}
          />
        )}

        {r.frecceSegnate > 0 && (
          <>
            <ElencoVolee
              simulazione={s}
              riepilogo={r}
              unita={unita}
              selezionata={selezionata}
              onScegli={setSelezionata}
              solaLettura={soloGuardare}
              onSalvaNota={salvaNota}
            />
            <RiepilogoSimulazione
              simulazione={s}
              riepilogo={r}
              nomiConteggi={etichetteConteggi(s.formato)}
            />
            <DoveSonoArrivate
              simulazione={s}
              riepilogo={r}
              posizioni={posizioni}
              conAnelli={conAnelli}
            />
          </>
        )}

        {!soloGuardare && (
          <div className={simulazioneStili.azioni}>
            {conferma ? (
              <>
                <Notice status="warning">
                  La simulazione e tutte le sue frecce verranno cancellate.
                </Notice>
                <Button variant="destructive" onClick={() => void elimina()}>
                  Elimina la simulazione
                </Button>
                <Button variant="text" onClick={() => setConferma(false)}>
                  Annulla
                </Button>
              </>
            ) : (
              <Button variant="text" onClick={() => setConferma(true)}>
                Elimina la simulazione
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

/**
 * Una simulazione di gara di un atleta: dell'atleta collegato (`/allenamento/AAAA-MM-GG/simulazione/:id`) con
 * tastierino, volée e riepilogo, oppure di un atleta seguito (`/allenatore/:atleta/…`) solo da guardare.
 */
export function SimulazioneAtleta({
  atletaId,
  base,
  solaLettura,
  indietro,
}: {
  atletaId: string
  base: string
  solaLettura: boolean
  indietro: string
}) {
  const { giorno = '', id = '' } = useParams()
  const s = useSimulazione(id, atletaId)
  if (s === undefined) {
    return <PageHeader title="Simulazione" back={{ label: indietro, href: base }} />
  }
  if (s === null) {
    return (
      <>
        <PageHeader
          title="Simulazione"
          back={{ label: indietro, href: giorno ? `${base}/${giorno}` : base }}
        />
        <EmptyState
          icon={Target}
          title="Simulazione non trovata"
          description="Questa simulazione non è sul telefono: può essere stata cancellata. Torna al giorno per vedere le altre."
        />
      </>
    )
  }
  if (giorno !== s.giorno)
    return <Navigate to={`${base}/${s.giorno}/simulazione/${s.id}`} replace />
  return <Tiro key={s.id} simulazione={s} base={base} solaLettura={solaLettura} />
}

/** Una simulazione di gara dell'atleta collegato. */
export function SimulazionePagina() {
  const io = useAtletaCorrente()
  return (
    <SimulazioneAtleta
      atletaId={io.id}
      base="/allenamento"
      solaLettura={false}
      indietro="Allenamento"
    />
  )
}
