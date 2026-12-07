import { describe, expect, it } from 'vitest'
import type { Gara } from './gare'
import type { Partecipazione } from './atleti'
import {
  adattaCurvaMirino,
  archiDallaStoria,
  calcolaMirini,
  descriviTacche,
  siPuoCalcolareMirini,
  QUOTA_ESCURSIONE_FUORI_CURVA,
  SCARTO_MINIMO_FUORI_CURVA,
  sogliaFuoriCurva,
  valoreSullaCurva,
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
  calcolata: false,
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

describe('calcolo dei mirini di campagna: tacca(d) = A + B/d + C·d', () => {
  // Una curva vera: A = 1, B = 10 (occhio sopra la freccia), C = 0,02 (caduta).
  const vera = (d: number) => 1 + 10 / d + 0.02 * d
  const daCurva = (distanze: number[], f: (d: number) => number = vera) =>
    distanze.map((distanza) => ({ distanza, valore: Math.round(f(distanza) * 100) / 100 }))

  it('le soglie di "fuori curva" sono 0,05 e il 3% dell’escursione, la più alta delle due', () => {
    expect(SCARTO_MINIMO_FUORI_CURVA).toBe(0.05)
    expect(QUOTA_ESCURSIONE_FUORI_CURVA).toBe(0.03)
    // Escursione piccola (0,10): vale il minimo.
    expect(sogliaFuoriCurva([2, 2.1])).toBe(0.05)
    // Escursione grande (10): il 3% è 0,30.
    expect(sogliaFuoriCurva([1, 11, 5])).toBeCloseTo(0.3, 10)
    // Al confine: il 3% di 5/3 è proprio 0,05.
    expect(sogliaFuoriCurva([0, 5 / 3])).toBeCloseTo(0.05, 10)
  })

  it('servono almeno 3 tacche, tra cui 10 e 60 m (quelle in mezzo a scelta)', () => {
    expect(siPuoCalcolareMirini([])).toBe(false)
    expect(siPuoCalcolareMirini(daCurva([10, 60]))).toBe(false)
    expect(siPuoCalcolareMirini(daCurva([10, 30]))).toBe(false)
    expect(siPuoCalcolareMirini(daCurva([5, 15, 20, 25, 45]))).toBe(false)
    expect(siPuoCalcolareMirini(daCurva([5, 20, 30, 60]))).toBe(false)
    expect(siPuoCalcolareMirini(daCurva([30, 10, 60]))).toBe(true)
    expect(siPuoCalcolareMirini(daCurva([10, 25, 40, 60]))).toBe(true)
    expect(siPuoCalcolareMirini(daCurva([10, 45, 60]))).toBe(true)
  })

  it('con tre tacche la curva è esatta', () => {
    const curva = adattaCurvaMirino(daCurva([10, 30, 60], vera))!
    // Le tre tacche stanno su due decimali: la curva ci passa quasi per forza, i coefficienti no.
    for (const d of [10, 30, 60]) {
      expect(valoreSullaCurva(curva, d)).toBeCloseTo(vera(d), 1)
    }
    const esatta = adattaCurvaMirino([
      { distanza: 10, valore: 2.2 },
      { distanza: 30, valore: 1.93 },
      { distanza: 60, valore: 2.37 },
    ])!
    expect(valoreSullaCurva(esatta, 10)).toBe(2.2)
    expect(valoreSullaCurva(esatta, 30)).toBe(1.93)
    expect(valoreSullaCurva(esatta, 60)).toBe(2.37)
  })

  it('ritrova i coefficienti di una curva senza arrotondamenti', () => {
    const curva = adattaCurvaMirino(
      [10, 20, 30, 45, 60].map((distanza) => ({ distanza, valore: vera(distanza) })),
    )!
    expect(curva.a).toBeCloseTo(1, 8)
    expect(curva.b).toBeCloseTo(10, 8)
    expect(curva.c).toBeCloseTo(0.02, 8)
  })

  it('senza almeno tre distanze diverse non c’è curva', () => {
    expect(adattaCurvaMirino([])).toBeNull()
    expect(adattaCurvaMirino(daCurva([10, 30]))).toBeNull()
    expect(
      adattaCurvaMirino([
        { distanza: 10, valore: 2 },
        { distanza: 10, valore: 2.1 },
        { distanza: 30, valore: 2 },
      ]),
    ).toBeNull()
  })

  it('calcola tutte le distanze di campagna senza tacca scritta, a due decimali', () => {
    const scritte = daCurva([10, 30, 60])
    const r = calcolaMirini(scritte)!
    expect(r.calcolate.map((c) => c.distanza)).toEqual([5, 15, 20, 25, 35, 40, 45, 50, 55])
    for (const c of r.calcolate) {
      expect(c.valore).toBeCloseTo(vera(c.distanza), 1)
      expect(c.valore).toBe(Math.round(c.valore * 100) / 100)
    }
    expect(r.fuoriCurva).toEqual([])
  })

  it('non calcola mai una distanza che ha già una tacca scritta', () => {
    const scritte = daCurva([5, 10, 20, 30, 60])
    const r = calcolaMirini(scritte)!
    expect(r.calcolate.map((c) => c.distanza)).toEqual([15, 25, 35, 40, 45, 50, 55])
  })

  it('senza almeno 3 tacche con 10 e 60 m non calcola niente', () => {
    expect(calcolaMirini(daCurva([10, 60]))).toBeNull()
    expect(calcolaMirini(daCurva([10, 30]))).toBeNull()
    expect(calcolaMirini(daCurva([5, 20, 30, 60]))).toBeNull()
    expect(calcolaMirini([])).toBeNull()
  })

  it('i minimi quadrati usano tutte le tacche scritte', () => {
    const scritte = daCurva([10, 20, 30, 45, 60])
    // Tutte sulla curva: stesso risultato che con le sole tre.
    const con5 = calcolaMirini(scritte)!
    const con3 = calcolaMirini(daCurva([10, 30, 60]))!
    expect(con5.calcolate.map((c) => c.distanza)).toEqual([5, 15, 25, 35, 40, 50, 55])
    for (const c of con5.calcolate) {
      const uguale = con3.calcolate.find((x) => x.distanza === c.distanza)!
      expect(c.valore).toBeCloseTo(uguale.valore, 1)
    }
    // Una tacca storta sposta la curva: ora il valore a 20 m non è più quello della curva vera.
    const storta = scritte.map((t) => (t.distanza === 45 ? { ...t, valore: t.valore + 0.5 } : t))
    const r = calcolaMirini(storta)!
    const a50 = r.calcolate.find((c) => c.distanza === 50)!.valore
    expect(Math.abs(a50 - vera(50))).toBeGreaterThan(0.05)
  })

  it('con più di tre tacche segnala quelle fuori curva, con il valore atteso', () => {
    const scritte = daCurva([10, 20, 30, 45, 60]).map((t) =>
      t.distanza === 45 ? { ...t, valore: t.valore + 0.5 } : t,
    )
    const r = calcolaMirini(scritte)!
    const fuori = r.fuoriCurva.find((f) => f.distanza === 45)!
    expect(fuori.valore).toBeCloseTo(vera(45) + 0.5, 2)
    // Attesa dalla curva dei minimi quadrati: tra quella vera e quella scritta.
    expect(fuori.atteso).toBeGreaterThan(vera(45))
    expect(fuori.atteso).toBeLessThan(fuori.valore)
    expect(fuori.atteso).toBe(Math.round(fuori.atteso * 100) / 100)
  })

  it('uno scarto sotto la soglia (0,02) non si segnala; con sole tre tacche non si segnala niente', () => {
    const scritte = daCurva([10, 20, 30, 45, 60]).map((t) =>
      t.distanza === 45 ? { ...t, valore: t.valore + 0.02 } : t,
    )
    expect(calcolaMirini(scritte)!.fuoriCurva).toEqual([])
    expect(calcolaMirini(daCurva([10, 30, 60]))!.fuoriCurva).toEqual([])
  })

  it('con un’escursione grande la soglia sale al 3%', () => {
    // Una curva con grande caduta: da circa 1 a circa 11 (soglia 0,30).
    const ripida = (d: number) => 1 + 0.1 * d + 0.5 / d
    const scritte = daCurva([10, 20, 30, 45, 60], ripida).map((t) =>
      t.distanza === 45 ? { ...t, valore: t.valore + 0.2 } : t,
    )
    // Scarto circa 0,12 su 0,2: sotto il 3% dell'escursione (circa 5 → 0,15): niente avviso.
    expect(calcolaMirini(scritte)!.fuoriCurva).toEqual([])
  })

  it('non propone valori che il database non ammette (negativi o oltre 999,99)', () => {
    // A = 2, B = -20, C = 0,1: a 5 m la curva dà -1,5.
    const f = (d: number) => 2 - 20 / d + 0.1 * d
    const r = calcolaMirini(daCurva([10, 30, 60], f))!
    expect(r.calcolate.some((c) => c.distanza === 5)).toBe(false)
    expect(r.calcolate.some((c) => c.distanza === 15)).toBe(true)
    for (const c of r.calcolate) {
      expect(c.valore).toBeGreaterThanOrEqual(0)
      expect(c.valore).toBeLessThanOrEqual(999.99)
    }
  })
})
