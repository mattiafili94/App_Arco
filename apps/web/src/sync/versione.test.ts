import { describe, expect, it } from 'vitest'
import { eObsoleta } from './versione'
import { versioneDaData } from './versioneBuild'

describe('versione minima', () => {
  it('più vecchia della minima = obsoleta', () => {
    expect(eObsoleta('0.1.0', '0.2.0')).toBe(true)
    expect(eObsoleta('0.9.9', '1.0.0')).toBe(true)
    expect(eObsoleta('1.2.3', '1.2.4')).toBe(true)
  })
  it('uguale o più nuova = a posto', () => {
    expect(eObsoleta('0.2.0', '0.2.0')).toBe(false)
    expect(eObsoleta('1.0.0', '0.9.9')).toBe(false)
    expect(eObsoleta('0.10.0', '0.9.0')).toBe(false)
  })
  it('numeri e non testo: 0.10 viene dopo 0.9', () => {
    expect(eObsoleta('0.9.0', '0.10.0')).toBe(true)
  })
  it('senza versione minima, o illeggibile, non blocca mai', () => {
    expect(eObsoleta('0.1.0', null)).toBe(false)
    expect(eObsoleta('0.1.0', undefined)).toBe(false)
    expect(eObsoleta('0.1.0', '')).toBe(false)
    expect(eObsoleta('0.1.0', 'abc')).toBe(false)
  })
  it('versioni di lunghezza diversa', () => {
    expect(eObsoleta('1.0', '1.0.1')).toBe(true)
    expect(eObsoleta('1.0.0', '1')).toBe(false)
  })
})

describe('versione che cresce da sola', () => {
  it('ha la forma AAAA.MM.GG.HHMM (UTC)', () => {
    expect(versioneDaData(new Date('2026-12-07T14:05:30Z'))).toBe('2026.12.07.1405')
    expect(versioneDaData(new Date('2027-01-02T00:00:00Z'))).toBe('2027.01.02.0000')
  })
  it('una build più recente è sempre più nuova della precedente', () => {
    const a = versioneDaData(new Date('2026-12-07T09:59:00Z'))
    const b = versioneDaData(new Date('2026-12-07T10:00:00Z'))
    const c = versioneDaData(new Date('2026-12-08T00:01:00Z'))
    expect(eObsoleta(a, b)).toBe(true)
    expect(eObsoleta(b, c)).toBe(true)
    expect(eObsoleta(c, a)).toBe(false)
  })
  it('una versione nuova supera la vecchia 0.1.0 e 0.0.0 non obbliga nessuno', () => {
    const v = versioneDaData(new Date('2026-12-07T10:00:00Z'))
    expect(eObsoleta('0.1.0', v)).toBe(true)
    expect(eObsoleta(v, '0.0.0')).toBe(false)
    expect(eObsoleta('0.1.0', '0.0.0')).toBe(false)
  })
})
