import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { conTema, scorreInOrizzontale, TEMI } from './aiuti'
import { simulaSupabase } from './supabase-finto'

async function controllaAccessibilita(page: Page) {
  const risultato = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    risultato.violations.map((v) => `${v.id}: ${v.help} ${v.nodes.map((n) => n.html).join(' | ')}`),
  ).toEqual([])
}

const apriTacche = async (page: Page) => {
  await page.goto('/allenamento')
  await page.getByRole('link', { name: /Tacche del mirino/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tacche del mirino' })).toBeVisible()
  // L'arco arriva dallo storico (Bruno ha gareggiato con l'olimpico).
  await expect(page.getByRole('radio', { name: 'Ricurvo' })).toBeVisible()
}

test.describe('tacche del mirino', () => {
  test('si scrivono sul telefono e arrivano al server', async ({ page }) => {
    const { tacche, posizioniMirino } = await simulaSupabase(page)
    await apriTacche(page)

    const indoor = page.getByRole('heading', { name: 'Indoor' }).locator('..')
    await indoor.getByLabel('18 m').fill('3,10')
    await indoor.getByLabel('Posizione del mirino').selectOption('7')

    await expect.poll(() => tacche.length, { timeout: 10_000 }).toBe(1)
    expect(tacche[0]).toMatchObject({
      divisione: 'OL',
      disciplina: 'indoor',
      distanza: 18,
      valore: 3.1,
      eliminata: false,
    })
    await expect.poll(() => posizioniMirino.length, { timeout: 10_000 }).toBe(1)
    expect(posizioniMirino[0]).toMatchObject({ disciplina: 'indoor', posizione: 7 })

    // Ricaricando c'è ancora tutto (copia sul telefono).
    await page.reload()
    await expect(
      page.getByRole('heading', { name: 'Indoor' }).locator('..').getByLabel('18 m'),
    ).toHaveValue('3,10')
  })

  test('senza rete si scrive lo stesso; al ritorno della rete parte', async ({ page, context }) => {
    const { tacche } = await simulaSupabase(page)
    await apriTacche(page)

    await context.setOffline(true)
    const outdoor = page.getByRole('heading', { name: 'Outdoor' }).locator('..')
    await outdoor.getByLabel('70 m').fill('4,25')
    await expect(outdoor.getByLabel('70 m')).toHaveValue('4,25')
    expect(tacche).toHaveLength(0)

    await context.setOffline(false)
    await expect.poll(() => tacche.length, { timeout: 15_000 }).toBe(1)
    expect(tacche[0]).toMatchObject({ disciplina: 'outdoor', distanza: 70, valore: 4.25 })
  })

  test('in campagna le tacche in mezzo si calcolano e sono segnate "stimata"', async ({ page }) => {
    await simulaSupabase(page)
    await apriTacche(page)
    const campagna = page.getByRole('heading', { name: 'Campagna' }).locator('..')
    await campagna.getByLabel('5 m', { exact: true }).fill('3')
    await campagna.getByLabel('15 m', { exact: true }).fill('4')
    await expect(campagna.getByText('Stimata: 3,50')).toBeVisible()
  })

  test.describe('accessibilità', () => {
    test.use({ reducedMotion: 'reduce' })

    for (const { scelta, attributo } of TEMI) {
      test(`accessibilità della pagina, tema ${scelta}, a 320 px`, async ({ page }) => {
        await simulaSupabase(page)
        await conTema(page, scelta)
        await page.setViewportSize({ width: 320, height: 12000 })
        await apriTacche(page)
        await expect(page.locator('html')).toHaveAttribute('data-theme', attributo)
        const indoor = page.getByRole('heading', { name: 'Indoor' }).locator('..')
        await indoor.getByLabel('18 m').fill('3,155')
        await expect(page.getByText(/al massimo due decimali/)).toBeVisible()
        expect(await scorreInOrizzontale(page)).toBe(false)
        await controllaAccessibilita(page)
      })
    }
  })
})
