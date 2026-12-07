import { describe, expect, it } from 'vitest'
import {
  dispersioneAngolare,
  handicapDaPunteggio,
  punteggioAtteso,
  punteggioMassimo,
  punteggioMedioFreccia,
  roundDelFormato,
  roundDelleProve,
  roundDellaProva,
  type RoundHandicap,
} from './handicap'
import { TABELLE_AGB } from './handicap.tabelle'
import { FORMATI, type FormatoSimulazione } from './segnapunti'

const tabella = (codice: string) => TABELLE_AGB[codice]!
const HANDICAP = Array.from({ length: 161 }, (_, i) => i - 10)

/** Il round deve dare gli stessi punteggi della tabella AGB, per ogni handicap da -10 a 150. */
function comeLaTabella(round: RoundHandicap, codice: string) {
  const { punteggi } = tabella(codice)
  for (const h of HANDICAP) {
    const atteso = punteggi[h + 10]
    if (atteso !== null && atteso !== undefined)
      expect([h, punteggioAtteso(h, round)]).toEqual([h, atteso])
  }
}

// WA 1440 (90 m): gli esempi della documentazione di archeryutils.
const WA1440_90: RoundHandicap = [
  { frecce: 36, distanza: 90, diametroCm: 122, sistema: '10_zone', indoor: false },
  { frecce: 36, distanza: 70, diametroCm: 122, sistema: '10_zone', indoor: false },
  { frecce: 36, distanza: 50, diametroCm: 80, sistema: '10_zone', indoor: false },
  { frecce: 36, distanza: 30, diametroCm: 80, sistema: '10_zone', indoor: false },
]

describe('formule AGB (esempi della documentazione di archeryutils)', () => {
  it('dispersione angolare e punteggio medio di una freccia', () => {
    expect(dispersioneAngolare(10, 25)).toBeCloseTo(0.0009498280098103058, 15)
    expect(dispersioneAngolare(50, 25)).toBeCloseTo(0.00376062, 8)
    expect(
      punteggioMedioFreccia(10, {
        frecce: 1,
        distanza: 70,
        diametroCm: 122,
        sistema: '10_zone',
        indoor: false,
      }),
    ).toBeCloseTo(9.401182682963338, 10)
  })

  it('punteggio atteso arrotondato per eccesso e handicap dal punteggio', () => {
    expect(punteggioAtteso(10, WA1440_90, false)).toBeCloseTo(1355.8270359849505, 8)
    expect(punteggioAtteso(10, WA1440_90)).toBe(1356)
    expect(punteggioAtteso(50, WA1440_90)).toBe(887)
    expect(punteggioAtteso(100, WA1440_90)).toBe(91)
    expect(handicapDaPunteggio(999, WA1440_90)).toBe(44)
  })
})

describe('tabelle ufficiali AGB', () => {
  for (const [codice, { round, punteggi, decimali }] of Object.entries(TABELLE_AGB)) {
    it(`${codice}: punteggio atteso per ogni handicap da -10 a 150`, () => {
      comeLaTabella(round, codice)
      for (const [h, valore] of decimali ?? []) {
        expect(Math.abs(punteggioAtteso(h, round, false) - valore)).toBeLessThan(1e-7)
      }
    })

    it(`${codice}: handicap dal punteggio (l'handicap più alto che fa quel punteggio)`, () => {
      HANDICAP.forEach((h, i) => {
        const punteggio = punteggi[i]
        // In una tabella ogni punteggio appartiene all'ultimo handicap che lo fa.
        if (punteggio === null || punteggio === undefined || punteggio === punteggi[i + 1]) return
        if (punteggio <= 0) return
        expect([punteggio, handicapDaPunteggio(punteggio, round)]).toEqual([punteggio, h])
      })
    })
  }
})

describe('handicap dal punteggio: coerente con il punteggio atteso', () => {
  for (const codice of ['wa18_triple', 'wa25_compound', 'wa720_70']) {
    it(`${codice}: per ogni punteggio, l'handicap dopo non ci arriva e quello prima sì`, () => {
      const { round } = tabella(codice)
      for (let punteggio = 1; punteggio <= punteggioMassimo(round); punteggio++) {
        const h = handicapDaPunteggio(punteggio, round)!
        if (h >= 150) continue
        expect(punteggioAtteso(h + 1, round)).toBeLessThan(punteggio)
        expect(punteggioAtteso(h - 1, round)).toBeGreaterThanOrEqual(punteggio)
      }
    })
  }

  it('casi limite: zero, negativo, oltre il massimo, round vuoto', () => {
    const { round } = tabella('wa18')
    expect(punteggioMassimo(round)).toBe(600)
    expect(handicapDaPunteggio(0, round)).toBeNull()
    expect(handicapDaPunteggio(-3, round)).toBeNull()
    expect(handicapDaPunteggio(601, round)).toBeNull()
    expect(handicapDaPunteggio(10, [])).toBeNull()
    // Il massimo ha un handicap (quello della tabella) e un punteggio di 1 ne ha uno altissimo.
    expect(handicapDaPunteggio(600, round)).toBe(tabella('wa18').punteggi.lastIndexOf(600) - 10)
    expect(handicapDaPunteggio(1, round)).toBeGreaterThan(150)
  })

  it('più punti = handicap più basso (o uguale)', () => {
    const { round } = tabella('wa720_60')
    let prima = Infinity
    for (let punteggio = 1; punteggio <= 720; punteggio += 7) {
      const h = handicapDaPunteggio(punteggio, round)!
      expect(h).toBeLessThanOrEqual(prima)
      prima = h
    }
  })
})

describe('i nostri formati', () => {
  const prove = (
    formato: FormatoSimulazione,
    bersaglio: Parameters<typeof roundDelleProve>[0]['bersaglio'],
    compound = false,
    distanza: 70 | 60 | 50 | null = null,
  ) => roundDelleProve({ formato, bersaglio, compound, distanza })!

  it('18 m e 25 m: singolo, trispot, compound (10 interno) come i round WA', () => {
    const casi: [FormatoSimulazione, 'singolo' | 'trispot', boolean, string][] = [
      ['18m', 'singolo', false, 'wa18'],
      ['18m', 'singolo', true, 'wa18_compound'],
      ['18m', 'trispot', false, 'wa18_triple'],
      ['18m', 'trispot', true, 'wa18_compound_triple'],
      ['25m', 'singolo', false, 'wa25'],
      ['25m', 'singolo', true, 'wa25_compound'],
      ['25m', 'trispot', false, 'wa25_triple'],
      ['25m', 'trispot', true, 'wa25_compound_triple'],
    ]
    for (const [formato, bersaglio, compound, codice] of casi) {
      const [round] = prove(formato, bersaglio, compound)
      comeLaTabella(round!, codice)
    }
  })

  it('25+18: due prove, prima i 25 m poi i 18 m', () => {
    const [venticinque, diciotto] = prove('25+18m', 'trispot', true)
    comeLaTabella(venticinque!, 'wa25_compound_triple')
    comeLaTabella(diciotto!, 'wa18_compound_triple')
    expect(
      punteggioMassimo(
        roundDelFormato({ formato: '25+18m', distanza: null, bersaglio: 'singolo' })!,
      ),
    ).toBe(1200)
  })

  it('outdoor 122 cm a 70, 60 e 50 m (senza distanza: 70 m); doppio = due prove uguali', () => {
    comeLaTabella(prove('70m', '122', false, 70)[0]!, 'wa720_70')
    comeLaTabella(prove('70m', '122', true, 60)[0]!, 'wa720_60')
    comeLaTabella(prove('70m', '122', false, 50)[0]!, 'wa720_50_b')
    comeLaTabella(prove('70m', '122')[0]!, 'wa720_70')
    const doppio = prove('doppio70m', '122', false, 60)
    expect(doppio).toHaveLength(2)
    doppio.forEach((r) => comeLaTabella(r, 'wa720_60'))
  })

  it('outdoor 80 cm ridotto: faccia a 6 anelli (10…5), la stessa delle tabelle "6-zone"', () => {
    expect(prove('70m', '80', true, 50)).toEqual([
      [{ frecce: 72, distanza: 50, diametroCm: 80, sistema: '10_zone_6_ring', indoor: false }],
    ])
  })

  it('outdoor a 40 e 30 m (gare giovanili): una prova qualsiasi', () => {
    comeLaTabella(roundDellaProva({ bersaglio: '122', distanza: 40, frecce: 72 })!, 'wa720_40')
    comeLaTabella(roundDellaProva({ bersaglio: '122', distanza: 30, frecce: 72 })!, 'wa720_30_b')
  })

  it('campagna e 3D non hanno handicap; nemmeno un indoor a una distanza diversa da 18 e 25 m', () => {
    for (const formato of FORMATI.filter((f) => ['12+12', '24+24', '3d'].includes(f))) {
      const bersaglio = formato === '3d' ? '3d' : 'campagna'
      expect(roundDelleProve({ formato, distanza: null, bersaglio })).toBeNull()
      expect(roundDelFormato({ formato, distanza: null, bersaglio })).toBeNull()
    }
    expect(roundDellaProva({ bersaglio: 'singolo', distanza: 20, frecce: 60 })).toBeNull()
    expect(roundDellaProva({ bersaglio: '122', distanza: null, frecce: 72 })).toBeNull()
    expect(roundDellaProva({ bersaglio: '122', distanza: 70, frecce: 0 })).toBeNull()
  })

  it('ogni formato con le frecce del segnapunti', () => {
    const doppio = roundDelFormato({ formato: 'doppio70m', distanza: 70, bersaglio: '80' })!
    expect(punteggioMassimo(doppio)).toBe(1440)
  })
})
