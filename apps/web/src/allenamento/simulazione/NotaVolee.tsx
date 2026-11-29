import { useState } from 'react'
import { NOTA_VOLEE_MASSIMA } from '@arco/shared'
import { Textarea } from '../../componenti/Textarea'

/** La nota di una volée: si scrive e si salva subito sul telefono. */
export function NotaVolee({
  indice,
  testo,
  etichetta,
  onSalva,
}: {
  indice: number
  testo: string
  etichetta: string
  onSalva(indice: number, testo: string): void
}) {
  const [valore, setValore] = useState(testo)
  return (
    <Textarea
      label={etichetta}
      rows={2}
      maxLength={NOTA_VOLEE_MASSIMA}
      value={valore}
      onChange={(e) => {
        setValore(e.target.value)
        onSalva(indice, e.target.value)
      }}
    />
  )
}
