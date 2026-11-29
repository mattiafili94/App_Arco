import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { conTema, scorreInOrizzontale, TEMI } from './aiuti'
import { CODICE_OROLOGIO_PROVA, simulaSupabase } from './supabase-finto'

async function controllaAccessibilita(page: Page) {
  // Aspetta che finiscano le transizioni dei pulsanti (un pulsante appena abilitato è ancora semitrasparente).
  await page.waitForTimeout(500)
  const risultato = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    risultato.violations.map(
      (v) => `${v.id}: ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    ),
  ).toEqual([])
}

const campo = (page: Page) => page.getByLabel('Codice mostrato sull’orologio')

async function collegaOrologio(page: Page) {
  await campo(page).fill(CODICE_OROLOGIO_PROVA.toLowerCase())
  await page.getByRole('button', { name: 'Collega', exact: true }).click()
  await expect(page.getByText('Orologio collegato.', { exact: true })).toBeVisible()
  // L'elenco arriva subito dopo dal server.
  await expect(page.getByRole('heading', { name: 'Instinct 2X' })).toBeVisible()
}

test.describe('collega orologio', () => {
  test('da Impostazioni: collega con il codice, poi scollega', async ({ page }) => {
    const { orologi } = await simulaSupabase(page)
    await page.goto('/impostazioni')
    await page.getByRole('link', { name: 'Orologio' }).click()
    await expect(page.getByText('Nessun orologio collegato.')).toBeVisible()

    await campo(page).fill('zzzzzz')
    await page.getByRole('button', { name: 'Collega', exact: true }).click()
    await expect(page.getByText(/Sull’orologio chiedi un codice nuovo/)).toBeVisible()
    expect(orologi).toHaveLength(0)

    await collegaOrologio(page)
    const elenco = page.getByRole('region', { name: 'Orologi collegati' })
    await expect(elenco.getByRole('heading', { name: 'Instinct 2X' })).toBeVisible()

    await elenco.getByRole('button', { name: 'Scollega', exact: true }).click()
    await elenco.getByRole('button', { name: 'Scollega Instinct 2X' }).click()
    await expect(page.getByText('Instinct 2X scollegato.')).toBeVisible()
    await expect(page.getByText('Nessun orologio collegato.')).toBeVisible()
    expect(orologi).toHaveLength(0)
  })

  test('senza rete lo dice e i pulsanti sono disattivati', async ({ page, context }) => {
    await simulaSupabase(page)
    await page.goto('/impostazioni/orologio')
    await collegaOrologio(page)

    await context.setOffline(true)
    await expect(page.getByText(/Serve la rete per vedere/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Collega', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Scollega', exact: true })).toBeDisabled()
  })

  test('a 320 px e con il testo al 200% nulla esce dallo schermo', async ({ page }) => {
    await simulaSupabase(page)
    await page.setViewportSize({ width: 320, height: 700 })
    await page.goto('/impostazioni/orologio')
    await collegaOrologio(page)
    await page.getByRole('button', { name: 'Scollega', exact: true }).click()
    expect(await scorreInOrizzontale(page)).toBe(false)
    await page.addStyleTag({ content: 'html { font-size: 200%; }' })
    await expect(page.getByRole('button', { name: 'Scollega Instinct 2X' })).toBeVisible()
    expect(await scorreInOrizzontale(page)).toBe(false)
  })

  test('campo e pulsanti sono abbastanza grandi per il dito (almeno 48 px)', async ({ page }) => {
    await simulaSupabase(page)
    await page.goto('/impostazioni/orologio')
    await collegaOrologio(page)
    for (const elemento of [
      campo(page),
      page.getByRole('button', { name: 'Collega', exact: true }),
      page.getByRole('button', { name: 'Scollega', exact: true }),
    ]) {
      expect((await elemento.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    }
  })

  test.describe('accessibilità', () => {
    test.use({ reducedMotion: 'reduce' })

    for (const { scelta, attributo } of TEMI) {
      test(`pagina Orologio: vuota, con errore, con elenco e conferma, tema ${scelta}`, async ({
        page,
      }) => {
        await simulaSupabase(page)
        await conTema(page, scelta)
        // Alto: la barra dei tab non deve coprire un pezzo di pagina (axe lo segnalerebbe).
        await page.setViewportSize({ width: 320, height: 1400 })
        await page.goto('/impostazioni/orologio')
        await expect(page.locator('html')).toHaveAttribute('data-theme', attributo)
        await expect(page.getByText('Nessun orologio collegato.')).toBeVisible()
        await controllaAccessibilita(page)

        await campo(page).fill('zzzzzz')
        await page.getByRole('button', { name: 'Collega', exact: true }).click()
        await expect(page.getByText(/Codice sbagliato o scaduto/)).toBeVisible()
        await controllaAccessibilita(page)

        await collegaOrologio(page)
        await page.getByRole('button', { name: 'Scollega', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Scollega Instinct 2X' })).toBeVisible()
        await controllaAccessibilita(page)
      })
    }
  })
})
