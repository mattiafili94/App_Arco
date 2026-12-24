import type { Page } from '@playwright/test'

export const PAGINE = [
  { percorso: '/gare', titolo: 'Gare' },
  { percorso: '/atleti', titolo: 'Atleti' },
  { percorso: '/classifica', titolo: 'Classifica' },
  { percorso: '/allenamento', titolo: 'Allenamento' },
  { percorso: '/impostazioni', titolo: 'Impostazioni' },
] as const

export const TEMI = [
  { scelta: 'chiaro', attributo: 'light' },
  { scelta: 'scuro', attributo: 'dark' },
  { scelta: 'alto-contrasto', attributo: 'contrast' },
] as const

/** Imposta il tema prima che la pagina si apra (come se l'atleta l'avesse già scelto). */
export async function conTema(page: Page, scelta: string) {
  await page.addInitScript((t) => localStorage.setItem('arco.tema', t), scelta)
}

/** Aspetta che il motore offline (service worker) sia attivo e controlli la pagina. */
export async function aspettaMotoreOffline(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const controllata = await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
  if (!controllata) await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
}

/** Fa scadere l'accesso salvato sul "telefono", come se l'ultimo rinnovo fosse di più di un'ora fa. */
export async function faiScadereAccesso(page: Page) {
  await page.evaluate(() => {
    const sessione = JSON.parse(localStorage.getItem('arco.sessione')!) as { expires_at: number }
    sessione.expires_at = Math.floor(Date.now() / 1000) - 3600
    localStorage.setItem('arco.sessione', JSON.stringify(sessione))
  })
}

/**
 * Come `faiScadereAccesso`, ma dal prossimo caricamento: la pagina aperta adesso non se ne accorge (altrimenti può
 * provare a rinnovare l'accesso prima che il test la ricarichi).
 */
export async function faiScadereAccessoAlRicaricamento(page: Page) {
  await page.addInitScript(() => {
    const salvata = localStorage.getItem('arco.sessione')
    if (salvata === null) return
    const sessione = JSON.parse(salvata) as { expires_at: number }
    sessione.expires_at = Math.floor(Date.now() / 1000) - 3600
    localStorage.setItem('arco.sessione', JSON.stringify(sessione))
  })
}

/** Vero se la pagina scorre in orizzontale (non deve mai succedere). */
export function scorreInOrizzontale(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}
