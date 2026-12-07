import { describe, expect, it } from 'vitest'
import type { Posizione } from './bersaglio'
import {
  analisiRosata,
  cmConVirgola,
  FACCIA_CM,
  fraseCentro,
  MINIMO_FRECCE_ROSATA,
  normalizzatoInCm,
  rosateDiSimulazione,
  rosateNelTempo,
} from './rosata'
import type { FormatoSimulazione, Simulazione } from './segnapunti'

/** Quattro frecce attorno a (cx, cy) a distanza `r`, più due al centro: 6 frecce con media (cx, cy). */
const attorno = (cx: number, cy: number, r: number): Posizione[] => [
  [cx + r, cy],
  [cx - r, cy],
  [cx, cy + r],
  [cx, cy - r],
  [cx + r, cy],
  [cx - r, cy],
]

describe('misure in cm', () => {
  it('la faccia vera di ogni bersaglio', () => {
    expect(FACCIA_CM).toEqual({ singolo: 40, trispot: 20, '122': 122, '80': 48 })
  })

  it('1 = bordo della faccia = metà del diametro', () => {
    expect(normalizzatoInCm('singolo', 1)).toBe(20)
    expect(normalizzatoInCm('trispot', 0.5)).toBe(5)
    expect(normalizzatoInCm('122', 1)).toBe(61)
    expect(normalizzatoInCm('80', 1)).toBe(24)
  })

  it('cm con la virgola, un decimale solo se serve', () => {
    expect(cmConVirgola(3)).toBe('3')
    expect(cmConVirgola(3.44)).toBe('3,4')
    expect(cmConVirgola(0.04)).toBe('0')
  })
})

describe('analisiRosata', () => {
  it('meno di 6 frecce con la posizione: niente analisi', () => {
    expect(MINIMO_FRECCE_ROSATA).toBe(6)
    const cinque = attorno(0, 0, 0.1).slice(0, 5)
    expect(analisiRosata('singolo', cinque)).toBeNull()
    // le frecce senza posizione (tastierino) non contano
    expect(analisiRosata('singolo', [...cinque, null, null, null])).toBeNull()
  })

  it('frecce simmetriche: centro 0, "al centro" e larghezza = raggio', () => {
    const r = analisiRosata('singolo', attorno(0, 0, 0.1))!
    expect(r.frecce).toBe(6)
    expect(r.centro[0]).toBeCloseTo(0)
    expect(r.centro[1]).toBeCloseTo(0)
    expect(r.distanzaCm).toBeCloseTo(0)
    expect(r.larghezzaCm).toBeCloseTo(2) // 0,1 × 20 cm
    expect(r.frase).toBe('In media al centro')
  })

  it('tutte in alto a destra: la frase lo dice', () => {
    // singolo: 20 cm per unità; centro a (0,15, -0,10) = 3 cm a destra, 2 cm in alto
    const r = analisiRosata('singolo', attorno(0.15, -0.1, 0.02))!
    expect(r.centroCm[0]).toBeCloseTo(3)
    expect(r.centroCm[1]).toBeCloseTo(-2)
    expect(r.frase).toBe('In media 2 cm in alto e 3 a destra')
  })

  it('la larghezza non dipende da dove sta la rosata', () => {
    const a = analisiRosata('122', attorno(0, 0, 0.05))!
    const b = analisiRosata('122', attorno(0.4, 0.3, 0.05))!
    expect(a.larghezzaCm).toBeCloseTo(b.larghezzaCm)
    expect(b.distanzaCm).toBeCloseTo(0.5 * 61)
  })

  it('le frecce senza posizione si saltano senza spostare il centro', () => {
    const r = analisiRosata('trispot', [...attorno(0.2, 0, 0.05), null])!
    expect(r.frecce).toBe(6)
    expect(r.centroCm[0]).toBeCloseTo(2)
  })
})

describe('fraseCentro', () => {
  it('"al centro" entro mezzo anello (singolo: 1 cm), non oltre', () => {
    expect(fraseCentro('singolo', [0.04, 0.03])).toBe('In media al centro')
    expect(fraseCentro('singolo', [0.06, 0])).toBe('In media 1 cm a destra')
  })

  it('mezzo anello dipende dal bersaglio (122 cm: 3 cm)', () => {
    expect(fraseCentro('122', [0.04, 0])).toBe('In media al centro') // 2,4 cm
    expect(fraseCentro('122', [0.06, 0])).toBe('In media 4 cm a destra') // 3,7 cm
  })

  it('una sola direzione quando l’altra arrotonda a zero', () => {
    expect(fraseCentro('122', [0, 0.2])).toBe('In media 12 cm in basso')
    expect(fraseCentro('122', [-0.2, 0.001])).toBe('In media 12 cm a sinistra')
  })

  it('in basso e a sinistra', () => {
    expect(fraseCentro('singolo', [-0.1, 0.2])).toBe('In media 4 cm in basso e 2 a sinistra')
  })
})

const sim = (
  formato: FormatoSimulazione,
  bersaglio: Simulazione['bersaglio'],
  posizioni: (Posizione | null)[] | undefined,
  extra: Partial<Simulazione> = {},
): Simulazione => ({
  id: 's1',
  atleta_id: 'a1',
  giorno: '2026-12-01',
  formato,
  distanza: formato === '70m' || formato === 'doppio70m' ? 70 : null,
  bersaglio,
  frecce: [],
  posizioni,
  conclusa: false,
  eliminata: false,
  creata_il: '2026-12-01T10:00:00.000Z',
  modificato_il: '2026-12-01T10:00:00.000Z',
  ...extra,
})

describe('rosateDiSimulazione', () => {
  it('una prova sola: la rosata di quelle frecce', () => {
    const r = rosateDiSimulazione(sim('18m', 'singolo', attorno(0, 0, 0.1)))
    expect(r).toHaveLength(1)
    expect(r[0]!.distanza).toBe(18)
    expect(r[0]!.rosata?.frecce).toBe(6)
  })

  it('25+18: una rosata per prova, ognuna con le sue frecce', () => {
    const prima = Array.from({ length: 60 }, (_, i) => attorno(0.1, 0, 0.05)[i % 6]!)
    const seconda = attorno(0, 0.1, 0.05)
    const r = rosateDiSimulazione(sim('25+18m', 'singolo', [...prima, ...seconda]))
    expect(r.map((p) => p.distanza)).toEqual([25, 18])
    expect(r[0]!.rosata?.centro[0]).toBeCloseTo(0.1)
    expect(r[0]!.rosata?.frecce).toBe(60)
    expect(r[1]!.rosata?.centro[1]).toBeCloseTo(0.1)
    expect(r[1]!.rosata?.frecce).toBe(6)
  })

  it('doppio 70 m: due prove alla stessa distanza, la seconda troppo corta non ha rosata', () => {
    const prima = Array.from({ length: 72 }, () => [0, 0] as Posizione)
    const seconda = attorno(0, 0, 0.1).slice(0, 4)
    const r = rosateDiSimulazione(sim('doppio70m', '122', [...prima, ...seconda]))
    expect(r.map((p) => p.distanza)).toEqual([70, 70])
    expect(r[0]!.rosata).not.toBeNull()
    expect(r[1]!.rosata).toBeNull()
    expect(r[1]!.posizioni).toHaveLength(4)
  })

  it('senza posizioni, o col bersaglio non toccabile: niente rosata', () => {
    expect(rosateDiSimulazione(sim('18m', 'singolo', undefined))[0]!.rosata).toBeNull()
    expect(rosateDiSimulazione(sim('12+12', 'campagna', attorno(0, 0, 0.1)))).toEqual([])
    expect(rosateDiSimulazione(sim('3d', '3d', attorno(0, 0, 0.1)))).toEqual([])
  })
})

describe('rosateNelTempo', () => {
  const giorno = (g: string, id: string, r = 0.1, extra: Partial<Simulazione> = {}) =>
    sim('18m', 'singolo', attorno(0, 0, r), { id, giorno: g, ...extra })

  it('raggruppa per bersaglio e distanza, dalla più vecchia', () => {
    const gruppi = rosateNelTempo([
      giorno('2026-12-03', 'c', 0.1),
      giorno('2026-12-01', 'a', 0.3),
      sim('70m', '122', attorno(0, 0, 0.1), { id: 'x' }),
      sim('25m', 'trispot', attorno(0, 0, 0.1), { id: 'y' }),
    ])
    expect(gruppi.map((g) => g.nome)).toEqual([
      '18 m · Bersaglio singolo',
      '25 m · Trispot',
      '70 m · 122 cm',
    ])
    const singolo = gruppi[0]!
    expect(singolo.righe.map((r) => r.simulazioneId)).toEqual(['a', 'c'])
    expect(singolo.righe[0]!.rosata.larghezzaCm).toBeGreaterThan(
      singolo.righe[1]!.rosata.larghezzaCm,
    )
    expect(singolo.posizioni).toHaveLength(12)
    expect(singolo.insieme.frecce).toBe(12)
  })

  it('la stessa distanza con bersagli diversi non si mescola; 70 m e 50 m neppure', () => {
    const gruppi = rosateNelTempo([
      sim('18m', 'singolo', attorno(0, 0, 0.1), { id: 'a' }),
      sim('18m', 'trispot', attorno(0, 0, 0.1), { id: 'b' }),
      sim('70m', '122', attorno(0, 0, 0.1), { id: 'c' }),
      sim('70m', '122', attorno(0, 0, 0.1), { id: 'd', distanza: 50 }),
    ])
    expect(gruppi.map((g) => g.chiave).sort()).toEqual([
      '122|50',
      '122|70',
      'singolo|18',
      'trispot|18',
    ])
  })

  it('compound e olimpico all’indoor sono gruppi diversi', () => {
    const gruppi = rosateNelTempo([
      sim('18m', 'singolo', attorno(0, 0, 0.1), { id: 'a' }),
      sim('18m', 'singolo', attorno(0, 0, 0.1), { id: 'b', compound: true }),
    ])
    expect(gruppi.map((g) => g.nome)).toEqual([
      '18 m · Bersaglio singolo',
      '18 m · Bersaglio singolo · Compound',
    ])
  })

  it('periodo: estremi compresi, cancellate escluse, prove corte escluse', () => {
    const lista = [
      giorno('2026-11-30', 'prima'),
      giorno('2026-12-01', 'inizio'),
      giorno('2026-12-31', 'fine'),
      giorno('2027-01-01', 'dopo'),
      giorno('2026-12-10', 'cancellata', 0.1, { eliminata: true }),
      sim('18m', 'singolo', attorno(0, 0, 0.1).slice(0, 5), { id: 'corta', giorno: '2026-12-10' }),
    ]
    const gruppi = rosateNelTempo(lista, '2026-12-01', '2026-12-31')
    expect(gruppi).toHaveLength(1)
    expect(gruppi[0]!.righe.map((r) => r.simulazioneId)).toEqual(['inizio', 'fine'])
    expect(rosateNelTempo(lista)).toHaveLength(1)
    expect(rosateNelTempo(lista)[0]!.righe).toHaveLength(4)
    expect(rosateNelTempo(lista, '2030-01-01')).toEqual([])
  })

  it('nessuna simulazione: nessun gruppo', () => {
    expect(rosateNelTempo([])).toEqual([])
  })

  it('doppio 70 m: due righe della stessa simulazione nello stesso gruppo', () => {
    const doppia = [...attorno(0, 0, 0.1), ...Array(66).fill([0, 0]), ...attorno(0.1, 0, 0.1)]
    const gruppi = rosateNelTempo([sim('doppio70m', '122', doppia, { id: 'd' })])
    expect(gruppi).toHaveLength(1)
    expect(gruppi[0]!.righe.map((r) => r.id)).toEqual(['d-0', 'd-1'])
  })
})
