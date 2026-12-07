import { describe, expect, it } from 'vitest'
import { BERSAGLI, DISTANZE_SCELTA, FORMATI_GARA } from './formati'
import { FORMATI } from './segnapunti'

const formati = Object.entries(FORMATI_GARA)

describe('modello dei formati', () => {
  it('il segnapunti propone i formati nell’ordine del modello', () => {
    expect(FORMATI).toEqual(Object.keys(FORMATI_GARA))
  })

  it('ogni formato usa bersagli che esistono, e i conteggi contano valori di quei bersagli', () => {
    for (const [, f] of formati) {
      expect(f.bersagli.length).toBeGreaterThan(0)
      for (const b of f.bersagli) {
        const valori = BERSAGLI[b].valori
        for (const c of f.conteggi) for (const v of c.valori) expect(valori).toContain(v)
      }
    }
  })

  it('ogni prova ha due parziali uguali; la distanza dipende dal tipo', () => {
    for (const [, f] of formati) {
      for (const p of f.prove) {
        expect((p.volee * p.frecceVolee) % 2).toBe(0)
        if (f.tipo === 'outdoor') expect(p.distanza).toBe('scelta')
        else if (f.tipo === 'indoor') expect(typeof p.distanza).toBe('number')
        else expect(p.distanza).toBeNull()
      }
    }
  })

  it('i bersagli indoor hanno una faccia per ogni distanza indoor; campagna e 3D niente handicap', () => {
    for (const [, f] of formati) {
      for (const b of f.bersagli) {
        const faccia = BERSAGLI[b].handicap
        if (f.tipo === 'campagna' || f.tipo === '3d') {
          expect(faccia).toBeNull()
          continue
        }
        expect(faccia?.indoor).toBe(f.tipo === 'indoor')
        for (const p of f.prove) {
          const diametro =
            typeof faccia!.diametroCm === 'number'
              ? faccia!.diametroCm
              : faccia!.diametroCm[p.distanza as number]
          expect(diametro).toBeGreaterThan(0)
        }
      }
    }
    expect(DISTANZE_SCELTA).toEqual([70, 60, 50])
  })
})
