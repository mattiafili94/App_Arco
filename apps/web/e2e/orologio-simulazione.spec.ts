import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { conTema, TEMI } from './aiuti'
import { ATLETA_PROVA, simulaSupabase } from './supabase-finto'

const SIMULAZIONE = '20000000-0000-0000-0000-000000000001'

/** Una simulazione di oggi che l'orologio sta segnando: è sul server, il telefono la scarica. */
function dallOrologio() {
  const adesso = new Date()
  const due = (n: number) => String(n).padStart(2, '0')
  return {
    id: SIMULAZIONE,
    atleta_id: ATLETA_PROVA.id,
    giorno: `${adesso.getFullYear()}-${due(adesso.getMonth() + 1)}-${due(adesso.getDate())}`,
    formato: '18m',
    distanza: null,
    bersaglio: 'trispot',
    frecce: ['10', '9'],
    note: {},
    posizioni: [],
    compound: false,
    conclusa: false,
    eliminata: false,
    padrone: 'orologio',
    creata_il: adesso.toISOString(),
    modificato_il: adesso.toISOString(),
    aggiornato_il: adesso.toISOString(),
  }
}

/** Dal tab Allenamento: oggi → la simulazione che l'elenco dà "In corso sull'orologio". */
async function apri(page: Page) {
  await page.goto('/allenamento')
  await page
    .getByRole('region', { name: 'Giorni' })
    .getByRole('link', { name: /· Oggi/ })
    .click()
  const riga = page.getByRole('region', { name: 'Simulazioni di gara' }).getByRole('link')
  await expect(riga).toContainText('2 frecce di 60 · In corso sull’orologio')
  await riga.click()
  await expect(page.getByText('In corso sull’orologio')).toBeVisible()
}

const tastierino = (page: Page) => page.getByRole('group', { name: 'Valore della freccia' })
const continua = (page: Page) => page.getByRole('button', { name: 'Continua sul telefono' })

test.describe('simulazione sull’orologio', () => {
  test('si guarda mentre si aggiorna da sola; poi si continua sul telefono', async ({
    page,
    context,
  }) => {
    await page.clock.install()
    const { simulazioni } = await simulaSupabase(page)
    simulazioni.push(dallOrologio())
    await apri(page)
    await expect(page.getByText(/Totale: 19 · 2 frecce su 60/)).toBeVisible()
    await expect(tastierino(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Tocca per correggere/ })).toHaveCount(0)

    // L'orologio manda un'altra freccia: arriva senza toccare niente.
    Object.assign(simulazioni[0]!, { frecce: ['10', '9', '8'] })
    await page.clock.runFor(31_000)
    await expect(page.getByText(/Totale: 27 · 3 frecce su 60/)).toBeVisible()

    await context.setOffline(true)
    await expect(continua(page)).toBeDisabled()
    await expect(page.getByText('Serve la rete per continuare sul telefono.')).toBeVisible()
    await context.setOffline(false)

    await continua(page).click()
    await expect(
      page.getByText('Le frecce non ancora arrivate dall’orologio andranno perse.'),
    ).toBeVisible()
    await continua(page).click()
    await expect(tastierino(page)).toBeVisible()
    await expect(page.getByText('In corso sull’orologio')).toHaveCount(0)
    expect(simulazioni[0]).toMatchObject({ padrone: 'telefono' })

    await tastierino(page).getByRole('button', { name: '7', exact: true }).click()
    await expect
      .poll(() => (simulazioni[0] as { frecce: string[] }).frecce.join(','), { timeout: 15_000 })
      .toBe('10,9,8,7')
  })

  test.describe('accessibilità', () => {
    test.use({ reducedMotion: 'reduce' })

    for (const { scelta, attributo } of TEMI) {
      test(`accessibilità della pagina e della conferma, tema ${scelta}`, async ({ page }) => {
        const { simulazioni } = await simulaSupabase(page)
        simulazioni.push(dallOrologio())
        await conTema(page, scelta)
        await page.setViewportSize({ width: 320, height: 3000 })
        await apri(page)
        await expect(page.locator('html')).toHaveAttribute('data-theme', attributo)
        await continua(page).click()
        // Aspetta la fine delle transizioni dei pulsanti.
        await page.waitForTimeout(500)
        const risultato = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
        expect(
          risultato.violations.map(
            (v) => `${v.id}: ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
          ),
        ).toEqual([])
        // A 320 px niente deve uscire di lato.
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          320,
        )
      })
    }
  })
})
