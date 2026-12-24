import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { aspettaMotoreOffline, faiScadereAccesso, faiScadereAccessoAlRicaricamento } from './aiuti'
import { simulaSupabase } from './supabase-finto'

// L'accesso si rinnova ogni ora con la rete. Chi riapre l'app al campo dopo più di un'ora ha l'accesso
// "scaduto", ma ancora salvato sul telefono: l'app deve aprirsi lo stesso, subito.

const titolo = (page: Page, nome: string) => page.getByRole('heading', { level: 1, name: nome })

type Server = Awaited<ReturnType<typeof simulaSupabase>>['server']

/** Apre l'app con la rete, fa scadere l'accesso, toglie la rete e riapre l'app. */
async function riapriOfflineDopoUnOra(page: Page, context: BrowserContext, server: Server) {
  await page.goto('/gare')
  await expect(titolo(page, 'Gare')).toBeVisible()
  await aspettaMotoreOffline(page)
  // La scheda dell'atleta è sul telefono: serve per aprire l'app senza rete.
  await page.waitForFunction(() => localStorage.getItem('arco.profilo') !== null)
  server.raggiungibile = false
  await context.setOffline(true)
  await faiScadereAccesso(page)
  await page.reload()
}

/** Fa passare i secondi con l'orologio finto, a piccoli passi: tra uno e l'altro arrivano le risposte. */
async function passano(page: Page, secondi: number) {
  for (let i = 0; i < secondi; i += 2) await page.clock.runFor(2000)
}

test('senza rete e con l accesso scaduto l app si apre subito', async ({ page, context }) => {
  const { server } = await simulaSupabase(page)
  await riapriOfflineDopoUnOra(page, context, server)

  await expect(titolo(page, 'Gare')).toBeVisible()
  await expect(page.getByRole('status')).toContainText('Offline')
  await page.goto('/allenamento')
  await expect(titolo(page, 'Allenamento')).toBeVisible()
})

test('Esci senza rete e con l accesso scaduto vale anche quando torna la rete', async ({
  page,
  context,
}) => {
  const { server } = await simulaSupabase(page)
  await riapriOfflineDopoUnOra(page, context, server)

  await page.goto('/impostazioni')
  await page.getByRole('button', { name: 'Esci', exact: true }).click()
  await page.getByRole('button', { name: 'Esci da questo telefono' }).click()
  await expect(titolo(page, 'Accedi')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('arco.sessione'))).toBeNull()

  server.raggiungibile = true
  await context.setOffline(false)
  await page.reload()
  await expect(titolo(page, 'Accedi')).toBeVisible()
})

test('quando torna la rete i dati si aggiornano senza aspettare il giro dei 5 minuti', async ({
  page,
  context,
}) => {
  // Orologio finto: i minuti di attesa passano in un attimo.
  await page.clock.install()
  const { server, richiesteCambiamenti } = await simulaSupabase(page)
  await riapriOfflineDopoUnOra(page, context, server)
  await expect(titolo(page, 'Gare')).toBeVisible()
  // Il rinnovo senza rete fallisce: per un minuto la libreria non ne prova un altro.
  await passano(page, 40)

  const prima = richiesteCambiamenti.length
  server.raggiungibile = true
  await context.setOffline(false)
  await passano(page, 120)
  await expect.poll(() => richiesteCambiamenti.length).toBeGreaterThan(prima)
})

test('con l accesso scaduto e la rete si rinnova da solo', async ({ page }) => {
  await simulaSupabase(page)
  await page.goto('/gare')
  await expect(titolo(page, 'Gare')).toBeVisible()
  await faiScadereAccesso(page)
  await page.reload()

  await expect(titolo(page, 'Gare')).toBeVisible()
  await page.waitForFunction(() => {
    const sessione = JSON.parse(localStorage.getItem('arco.sessione') ?? 'null')
    return sessione !== null && sessione.expires_at * 1000 > Date.now()
  })
})

test('con l accesso revocato, appena c è la rete si torna ad Accedi', async ({ page }) => {
  const { server } = await simulaSupabase(page)
  await page.goto('/gare')
  await expect(titolo(page, 'Gare')).toBeVisible()
  server.accessoRevocato = true
  await faiScadereAccessoAlRicaricamento(page)
  await page.reload()

  await expect(titolo(page, 'Accedi')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('non è più valido')
  expect(await page.evaluate(() => localStorage.getItem('arco.sessione'))).toBeNull()
})

test('con l accesso salvato rovinato si vede Accedi, non una pagina bianca', async ({ page }) => {
  await simulaSupabase(page)
  await page.goto('/gare')
  await expect(titolo(page, 'Gare')).toBeVisible()
  await page.evaluate(() => localStorage.setItem('arco.sessione', '{"rovinato'))
  await page.reload()
  await expect(titolo(page, 'Accedi')).toBeVisible()
})
