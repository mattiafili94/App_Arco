import type { BersaglioConAnelli, Posizione, ValoreFreccia } from '@arco/shared'
import { BersaglioTocco, type PuntoSuBersaglio } from '../../componenti/BersaglioTocco'
import { Button } from '../../componenti/Button'
import { Scelte } from '../../componenti/Scelte'
import { classeZona } from './zone'
import styles from './Simulazione.module.css'
import type { Modo } from './useModoSegnapunti'

/**
 * Come si segnano le frecce: scelta tastierino/bersaglio, il tastierino o il bersaglio da toccare, e
 * "Annulla ultima freccia". Il bersaglio da toccare esiste solo per indoor e outdoor (`conAnelli`).
 */
export function SegnaFrecce({
  bersaglio,
  conAnelli,
  compound,
  modo,
  onModo,
  valori,
  puntiProva,
  disabilitato,
  nessunaFreccia,
  onSegna,
  onAnnulla,
}: {
  bersaglio: string
  /** Il bersaglio con gli anelli, o `null` (campagna e 3D: solo tastierino). */
  conAnelli: BersaglioConAnelli | null
  compound: boolean
  modo: Modo
  onModo(modo: Modo): void
  valori: readonly ValoreFreccia[]
  puntiProva: PuntoSuBersaglio[]
  /** Tutte le frecce segnate e nessuna da correggere: non si può aggiungere altro. */
  disabilitato: boolean
  nessunaFreccia: boolean
  onSegna(valore: ValoreFreccia, posizione?: Posizione): void
  onAnnulla(): void
}) {
  const modoEffettivo: Modo = conAnelli === null ? 'tastierino' : modo
  return (
    <>
      {conAnelli !== null && (
        <Scelte
          label="Come segni le frecce"
          opzioni={[
            { valore: 'tastierino', etichetta: 'Tastierino' },
            { valore: 'bersaglio', etichetta: 'Bersaglio' },
          ]}
          valore={modo}
          onChange={(v) => onModo(v === 'bersaglio' ? 'bersaglio' : 'tastierino')}
        />
      )}
      {modoEffettivo === 'bersaglio' && conAnelli !== null ? (
        <BersaglioTocco
          bersaglio={conAnelli}
          compound={compound}
          punti={puntiProva}
          onSegna={(posizione, valore) => onSegna(valore, posizione)}
          disabilitato={disabilitato}
          etichetta="Bersaglio: tocca dove è arrivata la freccia. In alternativa usa il tastierino."
        />
      ) : (
        <div
          className={styles.tastierino}
          role="group"
          aria-label="Valore della freccia"
          data-colonne={valori.length > 8 || bersaglio === 'campagna' ? 4 : 3}
        >
          {valori.map((v) => (
            <button
              key={v}
              type="button"
              className={`${styles.tasto} ${classeZona(v)}`}
              disabled={disabilitato}
              onClick={() => onSegna(v)}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      <div className={styles.azioni}>
        <Button variant="secondary" disabled={nessunaFreccia} onClick={onAnnulla}>
          Annulla ultima freccia
        </Button>
      </div>
    </>
  )
}
