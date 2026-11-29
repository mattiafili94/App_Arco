import { describe, expect, it } from 'vitest'
import { eObsoleta } from './versione'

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
