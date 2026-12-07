/**
 * Versione dell'app, calcolata a ogni build: `AAAA.MM.GG.HHMM` (data e ora della build, in UTC).
 * Cresce da sola e si confronta con `eObsoleta` (numero per numero). Non usa i commit di git:
 * Cloudflare Pages clona la storia solo in parte e il conteggio sarebbe sbagliato.
 */
export function versioneDaData(quando: Date): string {
  const due = (n: number) => String(n).padStart(2, '0')
  const anno = quando.getUTCFullYear()
  const mese = due(quando.getUTCMonth() + 1)
  const giorno = due(quando.getUTCDate())
  const ora = due(quando.getUTCHours())
  const minuti = due(quando.getUTCMinutes())
  return `${anno}.${mese}.${giorno}.${ora}${minuti}`
}
