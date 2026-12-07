import { describe, expect, it } from 'vitest'
import type { ProvaGara } from './atleti'
import { handicapDaPunteggio, punteggioAtteso } from './handicap'
import {
  handicapDellaProva,
  migliorHandicap,
  proveConHandicap,
  roundDellaProvaDiGara,
} from './handicap.prove'
import { TABELLE_AGB } from './handicap.tabelle'

const prova = (chiave: string, totale: number, extra: Partial<ProvaGara> = {}): ProvaGara => {
  const [famiglia, nome] = chiave.split(':') as [ProvaGara['famiglia'], string]
  return {
    chiave,
    famiglia,
    prova: nome,
    divisione: 'OL',
    gara_codice: 'g1',
    data: '2026-03-14',
    totale,
    provvisoria: false,
    ...extra,
  }
}

/** Il punteggio che la tabella AGB dà per un handicap (l'handicap `h` sta alla posizione `h + 10`). */
const dallaTabella = (codice: string, h: number) => TABELLE_AGB[codice]!.punteggi[h + 10]!

describe('round delle prove di gara', () => {
  it('indoor: bersaglio singolo da 60 frecce, 40 cm a 18 m e 60 cm a 25 m', () => {
    expect(roundDellaProvaDiGara(prova('indoor:18m', 0))).toEqual([
      { frecce: 60, distanza: 18, diametroCm: 40, sistema: '10_zone', indoor: true },
    ])
    expect(roundDellaProvaDiGara(prova('indoor:25m', 0))![0]).toMatchObject({ diametroCm: 60 })
  })

  it('compound: 10 interno all’indoor, faccia da 80 cm all’outdoor', () => {
    const co = { divisione: 'CO' }
    expect(roundDellaProvaDiGara(prova('indoor:18m', 0, co))![0]!.sistema).toBe('10_zone_compound')
    expect(roundDellaProvaDiGara(prova('outdoor:50m', 0, co))![0]).toMatchObject({
      diametroCm: 80,
      sistema: '10_zone_6_ring',
      frecce: 72,
    })
    expect(roundDellaProvaDiGara(prova('outdoor:70m', 0))![0]).toMatchObject({
      diametroCm: 122,
      sistema: '10_zone',
    })
  })

  it('campagna, 3D, outdoor sotto i 30 m e indoor a distanze strane: niente handicap', () => {
    expect(roundDellaProvaDiGara(prova('campagna:12+12', 200))).toBeNull()
    expect(roundDellaProvaDiGara(prova('3d:3d', 200))).toBeNull()
    expect(roundDellaProvaDiGara(prova('outdoor:25m', 500))).toBeNull()
    expect(roundDellaProvaDiGara(prova('indoor:20m', 500))).toBeNull()
    expect(roundDellaProvaDiGara(prova('indoor:boh', 500))).toBeNull()
  })
})

describe('handicap di una prova di gara', () => {
  it('valori delle tabelle AGB: 18 m (60 frecce) e 70 m (72 frecce)', () => {
    // wa18 = 2 × 30 frecce = i nostri 60; wa720_70 = i nostri 72 a 70 m.
    expect(handicapDellaProva(prova('indoor:18m', dallaTabella('wa18', 40)))).toBe(40)
    expect(handicapDellaProva(prova('indoor:18m', dallaTabella('wa18', 60)))).toBe(60)
    expect(handicapDellaProva(prova('outdoor:70m', dallaTabella('wa720_70', 35)))).toBe(35)
    expect(handicapDellaProva(prova('outdoor:70m', dallaTabella('wa720_70', 70)))).toBe(70)
  })

  it('compound: tabelle compound all’indoor', () => {
    const co = { divisione: 'CO' }
    expect(handicapDellaProva(prova('indoor:18m', dallaTabella('wa18_compound', 30), co))).toBe(30)
    expect(handicapDellaProva(prova('indoor:25m', dallaTabella('wa25_compound', 45), co))).toBe(45)
  })

  it('più punti = handicap più basso', () => {
    const h = (totale: number) => handicapDellaProva(prova('indoor:18m', totale))!
    expect(h(580)).toBeLessThan(h(540))
    expect(h(540)).toBeLessThan(h(480))
  })

  it('è coerente con il punteggio atteso del round', () => {
    const p = prova('outdoor:60m', 610)
    const h = handicapDellaProva(p)!
    const round = roundDellaProvaDiGara(p)!
    expect(h).toBe(handicapDaPunteggio(610, round))
    expect(punteggioAtteso(h, round)).toBeGreaterThanOrEqual(610)
    expect(punteggioAtteso(h + 1, round)).toBeLessThan(610)
  })

  it('zero, oltre il massimo e prove senza handicap: null', () => {
    expect(handicapDellaProva(prova('indoor:18m', 0))).toBeNull()
    expect(handicapDellaProva(prova('indoor:18m', 601))).toBeNull()
    expect(handicapDellaProva(prova('3d:3d', 200))).toBeNull()
  })

  it('il punteggio massimo ha un handicap (molto basso), non null', () => {
    expect(handicapDellaProva(prova('indoor:18m', 600))).not.toBeNull()
  })
})

describe('prove con handicap e miglior handicap', () => {
  const prove = [
    prova('indoor:18m', 570, { gara_codice: 'g2', data: '2026-03-14' }),
    prova('outdoor:70m', 640, { gara_codice: 'g3', data: '2025-10-31' }),
    prova('indoor:18m', 540, { gara_codice: 'g1', data: '2026-01-10' }),
    prova('campagna:12+12', 300, { gara_codice: 'g4', data: '2026-05-01' }),
  ]

  it('solo le prove con handicap, dalla più vecchia', () => {
    const c = proveConHandicap(prove)
    expect(c.map((x) => x.prova.gara_codice)).toEqual(['g3', 'g1', 'g2'])
    expect(c[0]!.handicap).toBe(handicapDellaProva(prove[1]!))
  })

  it('miglior handicap della carriera e di un anno', () => {
    const c = proveConHandicap(prove)
    const tutti = c.map((x) => x.handicap)
    expect(migliorHandicap(c)!.handicap).toBe(Math.min(...tutti))
    const nel2026 = migliorHandicap(c, 2026)!
    expect(nel2026.prova.data.startsWith('2026')).toBe(true)
    expect(nel2026.prova.gara_codice).toBe('g2') // 570 batte 540 a 18 m
    expect(migliorHandicap(c, 2030)).toBeNull()
    expect(migliorHandicap([])).toBeNull()
  })

  it('a parità vale la prova più vecchia', () => {
    const c = proveConHandicap([
      prova('indoor:18m', 560, { gara_codice: 'b', data: '2026-02-01' }),
      prova('indoor:18m', 560, { gara_codice: 'a', data: '2026-01-01' }),
    ])
    expect(migliorHandicap(c)!.prova.gara_codice).toBe('a')
  })
})
