import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { conTema, scorreInOrizzontale, TEMI } from './aiuti'
import { simulaSupabase } from './supabase-finto'

const oggi = () => {
  const d = new Date()
  const due = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}

/** Una sessione di oggi del contafrecce: è sul server, il telefono la scarica. */
const sessione = (n: number, frecce: number, chiusa: boolean) => ({
  id: `30000000-0000-0000-0000-00000000000${n}`,
  atleta_id: '10000000-0000-0000-0000-00000000000b',
  giorno: oggi(),
  frecce,
  arco: 'OL',
  iniziata_il: `${oggi()}T0${n}:00:00.000Z`,
  modificato_il: `${oggi()}T0${n}:30:00.000Z`,
  eliminata: false,
  chiusa,
  padrone: 'orologio',
  aggiornato_il: `${oggi()}T0${n}:30:00+00:00`,
})

async function controllaAccessibilita(page: Page) {
  // Aspetta la fine delle transizioni dei pulsanti.
  await page.waitForTimeout(500)
  const risultato = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(risultato.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
}

/** Dal giorno di oggi si apre l'elenco delle sessioni. */
async function apri(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/allenamento')
  await page
    .getByRole('region', { name: 'Giorni' })
    .getByRole('link', { name: /· Oggi/ })
    .click()
  await page.getByRole('link', { name: /dall’orologio/ }).click()
  await expect(page.getByRole('heading', { name: 'Dall’orologio', level: 1 })).toBeVisible()
}

test.describe('sessioni del contafrecce', () => {
  test('si modifica quella chiusa e si elimina l’altra; quella aperta si guarda soltanto', async ({
    page,
  }) => {
    const { sessioniFrecce } = await simulaSupabase(page)
    sessioniFrecce.push(sessione(1, 40, true), sessione(2, 30, true), sessione(3, 25, false))
    await page.setViewportSize({ width: 320, height: 1600 })
    await apri(page)
    await expect(page.getByText('Dall’orologio oggi: 95 frecce')).toBeVisible()
    const righe = page.getByRole('list', { name: 'Sessioni' }).getByRole('listitem')
    await expect(righe).toHaveCount(3)
    await expect(righe.nth(2)).toContainText('In corso sull’orologio')
    await expect(righe.nth(2).getByRole('button')).toHaveCount(0)

    await righe
      .nth(0)
      .getByRole('button', { name: /^Modifica/ })
      .click()
    await page.getByLabel('Frecce di questa sessione').fill('36')
    await page.getByRole('button', { name: 'Salva' }).click()
    await expect(page.getByText('Dall’orologio oggi: 91 frecce')).toBeVisible()
    await expect.poll(() => sessioniFrecce[0]).toMatchObject({ frecce: 36, padrone: 'telefono' })

    await righe
      .nth(1)
      .getByRole('button', { name: /^Elimina/ })
      .click()
    await page.getByRole('button', { name: 'Elimina la sessione', exact: true }).click()
    await expect(page.getByText('Dall’orologio oggi: 61 frecce')).toBeVisible()
    await expect.poll(() => sessioniFrecce[1]).toMatchObject({ eliminata: true })
    await expect(righe).toHaveCount(2)
  })

  for (const { scelta, attributo } of TEMI) {
    test(`accessibilità dell’elenco, della modifica e della conferma, tema ${scelta}`, async ({
      page,
    }) => {
      const { sessioniFrecce } = await simulaSupabase(page)
      sessioniFrecce.push(sessione(1, 40, true), sessione(2, 25, false))
      await conTema(page, scelta)
      await page.setViewportSize({ width: 320, height: 1600 })
      await apri(page)
      await expect(page.locator('html')).toHaveAttribute('data-theme', attributo)
      await controllaAccessibilita(page)
      await page.getByRole('button', { name: /^Modifica/ }).click()
      await controllaAccessibilita(page)
      await page.getByRole('button', { name: 'Annulla' }).click()
      await page.getByRole('button', { name: /^Elimina/ }).click()
      await controllaAccessibilita(page)
      await page.addStyleTag({ content: 'html { font-size: 200% }' })
      expect(await scorreInOrizzontale(page)).toBe(false)
    })
  }
})
