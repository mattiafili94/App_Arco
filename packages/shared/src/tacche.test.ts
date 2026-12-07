import { describe, expect, it } from 'vitest'
import type { Gara } from './gare'
import type { Partecipazione } from './atleti'
import {
  archiDallaStoria,
  descriviTacche,
  distanzeDaMostrare,
  formattaValoreTacca,
  leggiValoreTacca,
  tacchePerSimulazione,
  tacheCampagna,
  type TaccaMirino,
} from './tacche'

const tacca = (dati: Partial<TaccaMirino> = {}): TaccaMirino => ({
  atleta_id: 'a1',
  divisione: 'OL',
  disciplina: 'outdoor',
  distanza: 70,
  valore: 4.25,
  nota: '',
  eliminata: false,
  modificato_il: '2026-12-07T10:00:00.000Z',
  ...dati,
})

describe('distanzeDaMostrare', () => {
  it('indoor: 18 e 25 m, per qualsiasi arco e classe', () => {
    expect(distanzeDaMostrare('indoor', 'OL', 'SM')).toEqual([18, 25])
    expect(distanzeDaMostrare('indoor', 'CO', 'MF')).toEqual([18, 25])
  })

  it('outdoor: solo la distanza di arco e classe (Senior olimpico → 70)', () => {
    expect(distanzeDaMostrare('outdoor', 'OL', 'SM')).toEqual([70])
    expect(distanzeDaMostrare('outdoor', 'OL', 'MF')).toEqual([60])
    expect(distanzeDaMostrare('outdoor', 'OL', 'RM')).toEqual([40])
    expect(distanzeDaMostrare('outdoor', 'OL', 'GF')).toEqual([25])
    expect(distanzeDaMostrare('outdoor', 'CO', 'SM')).toEqual([50])
  })

  it('outdoor: classe o arco non noti → tutte le distanze', () => {
    expect(distanzeDaMostrare('outdoor', 'OL', null)).toEqual([30, 40, 50, 60, 70])
    expect(distanzeDaMostrare('outdoor', 'OL', '')).toEqual([30, 40, 50, 60, 70])
    expect(distanzeDaMostrare('outdoor', 'XX', 'SM')).toEqual([30, 40, 50, 60, 70])
  })

  it('campagna: da 5 a 60 m, ogni 5 m', () => {
    const d = distanzeDaMostrare('campagna', 'AN', 'SM')
    expect(d).toHaveLength(12)
    expect(d[0]).toBe(5)
    expect(d[1]).toBe(10)
    expect(d.at(-1)).toBe(60)
  })
})

describe('tacheCampagna (interpolazione)', () => {
  it('tra due tacche scritte calcola le altre in linea retta (5→3,00 e 15→4,00: 10→3,50)', () => {
    const voci = tacheCampagna([
      { distanza: 5, valore: 3 },
      { distanza: 15, valore: 4 },
    ])
    expect(voci.find((v) => v.distanza === 10)).toEqual({
      distanza: 10,
      valore: 3.5,
      stimata: true,
    })
    expect(voci.find((v) => v.distanza === 5)).toEqual({ distanza: 5, valore: 3, stimata: false })
    expect(voci.find((v) => v.distanza === 15)).toEqual({ distanza: 15, valore: 4, stimata: false })
  })

  it('arrotonda a due decimali', () => {
    const voci = tacheCampagna([
      { distanza: 10, valore: 1 },
      { distanza: 25, valore: 2 },
    ])
    expect(voci.find((v) => v.distanza === 15)?.valore).toBe(1.33)
    expect(voci.find((v) => v.distanza === 20)?.valore).toBe(1.67)
  })

  it('mai oltre la tacca più lontana scritta (e nemmeno prima della più vicina)', () => {
    const voci = tacheCampagna([
      { distanza: 10, valore: 4 },
      { distanza: 20, valore: 6 },
    ])
    expect(voci).toHaveLength(12)
    expect(voci.find((v) => v.distanza === 25)).toEqual({
      distanza: 25,
      valore: null,
      stimata: false,
    })
    expect(voci.find((v) => v.distanza === 60)?.valore).toBeNull()
    expect(voci.find((v) => v.distanza === 5)?.valore).toBeNull()
    expect(voci.find((v) => v.distanza === 15)).toEqual({ distanza: 15, valore: 5, stimata: true })
  })

  it('con più tacche usa le due più vicine; una tacca sola non stima niente', () => {
    const voci = tacheCampagna([
      { distanza: 30, valore: 8 },
      { distanza: 5, valore: 3 },
      { distanza: 10, valore: 4 },
    ])
    expect(voci.find((v) => v.distanza === 20)).toEqual({ distanza: 20, valore: 6, stimata: true })
    const una = tacheCampagna([{ distanza: 20, valore: 5 }])
    expect(una.filter((v) => v.valore !== null)).toEqual([
      { distanza: 20, valore: 5, stimata: false },
    ])
  })

  it('senza tacche: tutte vuote', () => {
    expect(tacheCampagna([]).every((v) => v.valore === null && !v.stimata)).toBe(true)
  })
})

describe('leggiValoreTacca / formattaValoreTacca', () => {
  it('legge virgola e punto, fino a due decimali', () => {
    expect(leggiValoreTacca('4,25')).toBe(4.25)
    expect(leggiValoreTacca(' 4.25 ')).toBe(4.25)
    expect(leggiValoreTacca('3')).toBe(3)
    expect(leggiValoreTacca('0,5')).toBe(0.5)
    expect(leggiValoreTacca('999,99')).toBe(999.99)
  })

  it('rifiuta il resto', () => {
    expect(leggiValoreTacca('')).toBeNull()
    expect(leggiValoreTacca('abc')).toBeNull()
    expect(leggiValoreTacca('4,255')).toBeNull()
    expect(leggiValoreTacca('-1')).toBeNull()
    expect(leggiValoreTacca('1000')).toBeNull()
    expect(leggiValoreTacca('4,')).toBeNull()
    expect(leggiValoreTacca('1,2,3')).toBeNull()
  })

  it('scrive con due decimali e la virgola', () => {
    expect(formattaValoreTacca(4.25)).toBe('4,25')
    expect(formattaValoreTacca(3)).toBe('3,00')
    expect(formattaValoreTacca(3.4)).toBe('3,40')
  })
})

describe('archiDallaStoria', () => {
  const gara = (codice: string, dal: string) => ({ codice, dal }) as Gara
  const part = (codice: string, divisione: string) =>
    ({ atleta_id: 'a1', gara_codice: codice, divisione, classe: 'SM' }) as Partecipazione

  it('gli archi delle ultime stagioni, il più recente per primo', () => {
    const archi = archiDallaStoria(
      [part('g1', 'OL'), part('g2', 'CO'), part('g3', 'AN'), part('g4', 'OL')],
      [
        gara('g1', '2026-05-01'),
        gara('g2', '2026-10-01'),
        gara('g3', '2022-05-01'),
        gara('g4', '2025-03-01'),
      ],
      '2026-12-07',
    )
    // Il nudo del 2022 è troppo vecchio.
    expect(archi).toEqual(['CO', 'OL'])
  })

  it('ignora le divisioni che il database non conosce e le gare senza data', () => {
    const archi = archiDallaStoria(
      [part('g1', 'W1'), part('g2', 'OL'), part('g9', 'CO')],
      [gara('g1', '2026-05-01'), gara('g2', '2026-06-01')],
      '2026-12-07',
    )
    expect(archi).toEqual(['OL'])
  })
})

describe('tacchePerSimulazione', () => {
  const tacche = [
    tacca({ disciplina: 'outdoor', distanza: 70, valore: 4.25 }),
    tacca({ disciplina: 'indoor', distanza: 18, valore: 3.1 }),
    tacca({ disciplina: 'indoor', distanza: 25, valore: 3.5 }),
    tacca({ divisione: 'CO', disciplina: 'indoor', distanza: 18, valore: 6 }),
    tacca({ disciplina: 'outdoor', distanza: 60, valore: 9, eliminata: true }),
  ]

  it('outdoor: la tacca della distanza della simulazione', () => {
    expect(
      tacchePerSimulazione(tacche, { formato: '70m', distanza: 70, compound: undefined }),
    ).toEqual([{ divisione: 'OL', distanza: 70, valore: 4.25 }])
  })

  it('una tacca eliminata non si mostra', () => {
    expect(
      tacchePerSimulazione(tacche, { formato: '70m', distanza: 60, compound: undefined }),
    ).toEqual([])
  })

  it('indoor 18 m: compound sceglie il compound, altrimenti gli altri archi', () => {
    expect(
      tacchePerSimulazione(tacche, { formato: '18m', distanza: null, compound: true }),
    ).toEqual([{ divisione: 'CO', distanza: 18, valore: 6 }])
    expect(
      tacchePerSimulazione(tacche, { formato: '18m', distanza: null, compound: false }),
    ).toEqual([{ divisione: 'OL', distanza: 18, valore: 3.1 }])
  })

  it('25+18 m: le due distanze', () => {
    expect(
      tacchePerSimulazione(tacche, { formato: '25+18m', distanza: null, compound: false }).map(
        (t) => t.distanza,
      ),
    ).toEqual([25, 18])
  })

  it('compound non indicato: tutti gli archi che hanno quella tacca', () => {
    expect(
      tacchePerSimulazione(tacche, { formato: '18m', distanza: null }).map((t) => t.divisione),
    ).toEqual(['OL', 'CO'])
  })

  it('campagna e 3D: nessuna distanza, nessuna tacca', () => {
    expect(tacchePerSimulazione(tacche, { formato: '12+12', distanza: null })).toEqual([])
    expect(tacchePerSimulazione(tacche, { formato: '3d', distanza: null })).toEqual([])
  })
})

describe('descriviTacche', () => {
  it('una sola tacca: distanza e valore', () => {
    expect(descriviTacche([{ divisione: 'OL', distanza: 70, valore: 4.25 }])).toBe('70 m: 4,25')
  })

  it('più archi: il nome dell’arco accanto a ogni tacca', () => {
    expect(
      descriviTacche([
        { divisione: 'OL', distanza: 18, valore: 3.1 },
        { divisione: 'CO', distanza: 18, valore: 6 },
      ]),
    ).toBe('18 m (Ricurvo): 3,10 · 18 m (Compound): 6,00')
  })

  it('nessuna tacca: testo vuoto', () => {
    expect(descriviTacche([])).toBe('')
  })
})
