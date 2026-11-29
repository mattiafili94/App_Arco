import type {
  etichetteConteggi,
  RiepilogoSimulazione as Riepilogo,
  Simulazione,
} from '@arco/shared'
import { ListGroup, ListRow } from '../../componenti/List'
import { ConfrontoMedie } from '../../pagine/ConfrontoMedie'
import { metri } from './metri'

/** Il riepilogo: punteggio per prova, totale, conteggi, media, e il confronto con le altre gare. */
export function RiepilogoSimulazione({
  simulazione,
  riepilogo: r,
  nomiConteggi: [nome1, nome2],
}: {
  simulazione: Simulazione
  riepilogo: Riepilogo
  nomiConteggi: ReturnType<typeof etichetteConteggi>
}) {
  return (
    <>
      <ListGroup title="Riepilogo">
        {r.prove.map((p, i) => (
          <ListRow
            key={i}
            label={r.prove.length > 1 ? `Prova ${i + 1}${metri(p.prova.distanza)}` : 'Punteggio'}
            value={String(p.totale)}
            description={`Parziali ${p.parziali[0]} + ${p.parziali[1]}`}
          />
        ))}
        {r.prove.length > 1 && <ListRow label="Totale" value={String(r.totale)} />}
        <ListRow label={`${nome1} e ${nome2}`} value={`${r.conteggi[0]} · ${r.conteggi[1]}`} />
        {r.media !== null && (
          <ListRow label="Media per freccia" value={String(r.media).replace('.', ',')} />
        )}
      </ListGroup>

      <ConfrontoMedie simulazione={simulazione} />
    </>
  )
}
