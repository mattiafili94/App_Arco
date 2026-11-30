// Disegna le icone dell'app (il bersaglio della Compagnia) senza dipendenze e senza SDK in CI:
//   node icone.mjs            le icone per lo store (store/) e per le taglie già in icone/
//   node icone.mjs --taglie   rilegge le taglie dai dispositivi dell'SDK e riscrive anche monkey.jungle
// `--taglie` serve solo quando cambia l'elenco dei prodotti nel manifest.
import { Buffer } from 'node:buffer'
import { log } from 'node:console'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const qui = dirname(fileURLToPath(import.meta.url))
const BLU = [30, 79, 168] // come apps/web/public/icona.svg
const BIANCO = [255, 255, 255]
const TAGLIA_BASE = 62 // Instinct 2X: l'icona in resources/immagini
const INIZIO = '# Icone per taglia (scritte da `node icone.mjs --taglie`: non modificare a mano).'

// Cerchi come frazioni del raggio, dall'esterno: [fino a, colore]. null = trasparente.
const DISCO = [
  [1, BLU],
  [0.77, BIANCO],
  [0.66, BLU],
  [0.49, BIANCO],
  [0.38, BLU],
  [0.17, BIANCO],
]
// Per gli schermi a 2 colori: solo anelli bianchi, il resto trasparente.
const ANELLI = [
  [1, BIANCO],
  [0.84, null],
  [0.62, BIANCO],
  [0.46, null],
  [0.22, BIANCO],
]

/** Un PNG quadrato di `lato` pixel; `sfondo` riempie quello che sta fuori dal bersaglio. */
function png(lato, cerchi, { margine = 0, sfondo = null } = {}) {
  const SOTTO = 4 // campioni per pixel e per lato: bordi morbidi
  const raggio = lato / 2 - margine
  const righe = Buffer.alloc(lato * (lato * 4 + 1))
  for (let y = 0; y < lato; y++) {
    for (let x = 0; x < lato; x++) {
      const somma = [0, 0, 0]
      let pieni = 0
      for (let sy = 0; sy < SOTTO; sy++) {
        for (let sx = 0; sx < SOTTO; sx++) {
          const d =
            Math.hypot(x + (sx + 0.5) / SOTTO - lato / 2, y + (sy + 0.5) / SOTTO - lato / 2) /
            raggio
          let colore = sfondo
          for (const [fino, c] of cerchi) if (d <= fino) colore = c
          if (!colore) continue
          pieni++
          colore.forEach((v, i) => (somma[i] += v))
        }
      }
      const p = y * (lato * 4 + 1) + 1 + x * 4
      somma.forEach((v, i) => (righe[p + i] = pieni ? Math.round(v / pieni) : 0))
      righe[p + 3] = Math.round((pieni / SOTTO ** 2) * 255)
    }
  }
  const pezzo = (tipo, dati) => {
    const corpo = Buffer.concat([Buffer.from(tipo), dati])
    const uscita = Buffer.alloc(corpo.length + 8)
    uscita.writeUInt32BE(dati.length, 0)
    corpo.copy(uscita, 4)
    uscita.writeUInt32BE(crc32(corpo), corpo.length + 4)
    return uscita
  }
  const testa = Buffer.alloc(13)
  testa.writeUInt32BE(lato, 0)
  testa.writeUInt32BE(lato, 4)
  testa.set([8, 6], 8) // 8 bit, RGBA
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pezzo('IHDR', testa),
    pezzo('sRGB', Buffer.from([0])),
    pezzo('IDAT', deflateSync(righe, { level: 9 })),
    pezzo('IEND', Buffer.alloc(0)),
  ])
}

function scrivi(percorso, contenuto) {
  mkdirSync(dirname(join(qui, percorso)), { recursive: true })
  writeFileSync(join(qui, percorso), contenuto)
}

/** Cartella `<lato>` (a colori) o `<lato>-bn` (2 colori) con la sua icona. */
function icona(nome) {
  const lato = Number.parseInt(nome, 10)
  const cerchi = nome.endsWith('-bn') ? ANELLI : DISCO
  scrivi(`icone/${nome}/icona.png`, png(lato, cerchi, { margine: 1 }))
  scrivi(
    `icone/${nome}/immagini.xml`,
    '<drawables>\n    <bitmap id="Icona" filename="icona.png"/>\n</drawables>\n',
  )
}

/** Legge la taglia di ogni prodotto del manifest e riscrive il blocco in fondo a monkey.jungle. */
function taglie() {
  const dispositivi = join(process.env.APPDATA, 'Garmin', 'ConnectIQ', 'Devices')
  const manifest = readFileSync(join(qui, 'manifest.xml'), 'utf8')
  const righe = []
  const nomi = new Set()
  for (const [, id] of manifest.matchAll(/iq:product id="([^"]+)"/g)) {
    const dati = JSON.parse(readFileSync(join(dispositivi, id, 'compiler.json'), 'utf8'))
    const { width, height } = dati.launcherIcon
    if (width !== height) throw new Error(`${id}: icona ${width}x${height} non quadrata`)
    const duecolori = dati.bitsPerPixel === 1
    if (duecolori && width === TAGLIA_BASE) continue // basta quella di base
    const nome = `${width}${duecolori ? '-bn' : ''}`
    nomi.add(nome)
    righe.push(`${id}.resourcePath = $(${id}.resourcePath);icone/${nome}`)
  }
  const jungle = readFileSync(join(qui, 'monkey.jungle'), 'utf8').split(INIZIO)[0].trimEnd()
  scrivi('monkey.jungle', `${jungle}\n\n${INIZIO}\n${righe.join('\n')}\n`)
  return nomi
}

const nomi = process.argv.includes('--taglie')
  ? taglie()
  : existsSync(join(qui, 'icone'))
    ? new Set(readdirSync(join(qui, 'icone')))
    : new Set()
nomi.forEach(icona)

// L'icona di base (schermi a 2 colori da 62 px).
scrivi('resources/immagini/icona.png', png(TAGLIA_BASE, ANELLI, { margine: 1 }))
// Store: 500×500 con sfondo pieno (né nero né trasparente) e 10 px di margine.
scrivi('store/icona-500.png', png(500, DISCO.slice(1), { margine: 10, sfondo: BLU }))
// Facoltative: l'icona nello store sull'orologio, 128×128, a colori.
scrivi('store/icona-orologio-128.png', png(128, DISCO, { margine: 2 }))
log(`Icone scritte (${nomi.size} taglie per l'orologio).`)
