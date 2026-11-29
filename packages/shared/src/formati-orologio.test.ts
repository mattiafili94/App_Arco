import { describe, expect, it } from 'vitest'
import { formatiOrologio, jsonFormatiOrologio } from './formati-orologio.ts'
import {
  bersagliAmmessi,
  FORMATI,
  frecceTotaliSimulazione,
  haTimer,
  puntiFreccia,
  riepilogoSimulazione,
  valoriAmmessi,
  type Bersaglio,
  type ValoreFreccia,
} from './segnapunti'

const json = JSON.parse(jsonFormatiOrologio()) as ReturnType<typeof formatiOrologio>
const formato = (codice: string) => json.formati.find((f) => f.codice === codice)!

describe('formati per gli orologi', () => {
  it('contiene tutti i formati, nello stesso ordine', () => {
    expect(json.formati.map((f) => f.codice)).toEqual([...FORMATI])
  })

  it('ha le stesse frecce totali, volée, bersagli e timer del segnapunti', () => {
    for (const codice of FORMATI) {
      const f = formato(codice)
      const totali = frecceTotaliSimulazione({ formato: codice, distanza: null })
      expect(f.frecceTotali).toBe(totali)
      expect(f.prove.reduce((s, p) => s + p.volee * p.frecceVolee, 0)).toBe(totali)
      expect(f.bersagli).toEqual(bersagliAmmessi(codice))
      expect(f.timer).toBe(haTimer(codice))
    }
  })

  it('ha i valori ammessi di ogni bersaglio, dal più alto, con i loro punti', () => {
    for (const [bersaglio, { valori }] of Object.entries(json.bersagli)) {
      expect(valori).toEqual(valoriAmmessi(bersaglio as Bersaglio))
      const punti = valori.map((v) => json.punti[v]!)
      expect(punti).toEqual(valori.map(puntiFreccia))
      expect(punti).toEqual([...punti].sort((a, b) => b - a))
    }
    const usati = FORMATI.flatMap(bersagliAmmessi)
    expect(Object.keys(json.bersagli).sort()).toEqual([...new Set(usati)].sort())
  })

  it('conta in fondo le stesse frecce del riepilogo', () => {
    for (const codice of FORMATI) {
      for (const bersaglio of bersagliAmmessi(codice)) {
        // Frecce in numero diverso per ogni valore, così uno scambio di valori si vede.
        const frecce = valoriAmmessi(bersaglio).flatMap((v, i) =>
          Array<ValoreFreccia>(i + 1).fill(v),
        )
        const s = { formato: codice, distanza: null, bersaglio, frecce }
        const segnate = frecce.slice(0, frecceTotaliSimulazione(s))
        expect(
          formato(codice).conteggi.map((c) => segnate.filter((v) => c.valori.includes(v)).length),
        ).toEqual(riepilogoSimulazione(s).conteggi)
      }
    }
  })

  it('usa etichette corte e fa scegliere la distanza solo all’outdoor', () => {
    expect(formato('70m').etichetta).toBe('Round')
    expect(formato('doppio70m').etichetta).toBe('Doppio round')
    expect(formato('doppio70m').distanze.map((d) => d.etichetta)).toEqual([
      'Doppio 70 m',
      'Doppio 60 m',
      'Doppio 50 m',
    ])
    expect(formato('25+18m').distanze).toEqual([])
    expect(formato('25+18m').prove.map((p) => p.distanza)).toEqual([25, 18])
    expect(formato('70m').prove[0]).not.toHaveProperty('distanza')
    expect(formato('3d').prove[0]).not.toHaveProperty('distanza')
    for (const f of json.formati) expect(f.etichetta.length).toBeLessThanOrEqual(14)
  })
})
