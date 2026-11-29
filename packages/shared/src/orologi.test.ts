import { describe, expect, it } from 'vitest'
import { pulisciCodiceOrologio } from './orologi'

describe('pulisciCodiceOrologio', () => {
  it('toglie gli spazi e mette le maiuscole', () => {
    expect(pulisciCodiceOrologio(' ab3 x9k ')).toBe('AB3X9K')
  })

  it('non va oltre i 6 caratteri', () => {
    expect(pulisciCodiceOrologio('abc def gh')).toBe('ABCDEF')
  })

  it('un campo vuoto resta vuoto', () => {
    expect(pulisciCodiceOrologio('   ')).toBe('')
  })
})
