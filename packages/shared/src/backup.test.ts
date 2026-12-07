import { describe, expect, it } from 'vitest'
import { COPIE_DA_TENERE, copieDaCancellare, nomeCopia } from './backup.ts'

const copie = (n: number) =>
  Array.from({ length: n }, (_, i) => nomeCopia(new Date(Date.UTC(2026, 11, 6 + 7 * i, 4, 5))))

describe('nomeCopia', () => {
  it('scrive la data in UTC con zeri davanti', () => {
    expect(nomeCopia(new Date(Date.UTC(2026, 0, 4, 3, 7)))).toBe('arco-2026-01-04T0307Z.tar.gpg')
  })
})

describe('copieDaCancellare', () => {
  it('non cancella nulla con 8 copie o meno', () => {
    expect(copieDaCancellare(copie(COPIE_DA_TENERE))).toEqual([])
    expect(copieDaCancellare([])).toEqual([])
  })
  it('cancella le più vecchie, in qualunque ordine arrivino', () => {
    const tutte = copie(10)
    expect(copieDaCancellare([...tutte].reverse())).toEqual(tutte.slice(0, 2))
  })
  it('ignora i file con altri nomi', () => {
    const tutte = copie(9)
    expect(copieDaCancellare([...tutte, 'note.txt', 'arco-prova.tar.gpg'])).toEqual([tutte[0]])
  })
  it('tiene sempre almeno una copia', () => {
    expect(copieDaCancellare(copie(3), 0)).toEqual(copie(3).slice(0, 2))
  })
})
