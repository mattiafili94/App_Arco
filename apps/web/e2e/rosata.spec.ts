import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { conTema, scorreInOrizzontale, TEMI } from './aiuti'
import { ATLETA_PROVA, simulaSupabase } from './supabase-finto'

const due = (n: number) => String(n).padStart(2, '0')
/** "AAAA-MM-GG" di `giorniFa` giorni fa (le date sono relative a oggi). */
function giornoFa(giorniFa: number) {
  const d = new Date()
  d.setDate(d.getDate() - giorniFa)
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}

/** Sei frecce attorno al punto (cx, cy), a distanza r (singolo: 20 cm per unità). */
const attorno = (cx: number, cy: number, r: number) => [
  [cx + r, cy],
  [cx - r, cy],
  [cx, cy + r],
  [cx, cy - r],
  [cx + r, cy],
  [cx - r, cy],
]

/** Una simulazione di 18 m al bersaglio singolo con 6 frecce segnate toccando: è già sul server. */
function simulazione(n: number, giorniFa: number, r: number) {
  const adesso = new Date().toISOString()
  return {
    id: `20000000-0000-0000-0000-00000000010${n}`,
    atleta_id: ATLETA_PROVA.id,
    giorno: giornoFa(giorniFa),
    formato: '18m',
    distanza: null,
    bersaglio: 'singolo',
    frecce: ['9', '9', '9', '9', '9', '9'],
    note: {},
    posizioni: attorno(0.1, -0.1, r),
    compound: false,
    conclusa: false,
    eliminata: false,
    padrone: 'telefono',
    creata_il: adesso,
    modificato_il: adesso,
    aggiornato_il: adesso,
  }
}

async function controllaAccessibilita(page: Page) {
  // Aspetta che finiscano le transizioni dei controlli.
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

test.use({ reducedMotion: 'reduce' })

let sulServer: Record<string, unknown>[] = []

test.beforeEach(async ({ page }) => {
  const { simulazioni } = await simulaSupabase(page)
  simulazioni.push(simulazione(1, 12, 0.1), simulazione(2, 2, 0.05))
  sulServer = simulazioni
})

/** Dal tab Allenamento: "La mia rosata". */
async function apriRosata(page: Page) {
  await page.goto('/allenamento')
  await page.getByRole('link', { name: /La mia rosata/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'La mia rosata' })).toBeVisible()
  await expect(page.getByRole('region', { name: '18 m · Bersaglio singolo' })).toBeVisible()
}

test.describe('rosata', () => {
  test('la pagina mostra il centro, la larghezza e come cambia', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 2400 })
    await apriRosata(page)
    // Centro a 0,1 a destra e 0,1 in alto = 2 cm a destra e 2 in alto.
    await expect(page.getByText('In media 2 cm in alto e 2 a destra').first()).toBeVisible()
    await expect(page.getByText('12 frecce in 2 simulazioni')).toBeVisible()
    await expect(
      page.getByRole('group', { name: 'Larghezza della rosata, 18 m · Bersaglio singolo' }),
    ).toBeVisible()
  })

  test('i periodi: ultimi 30 giorni di base, "Tutto" prende anche le più vecchie', async ({
    page,
  }) => {
    sulServer.push(simulazione(3, 90, 0.2))
    await page.setViewportSize({ width: 390, height: 2400 })
    await apriRosata(page)
    await expect(page.getByText('12 frecce in 2 simulazioni')).toBeVisible()
    await page.getByRole('combobox', { name: 'Periodo' }).selectOption('tutto')
    await expect(page.getByText('18 frecce in 3 simulazioni')).toBeVisible()
  })

  test('funziona anche senza rete (dati del telefono)', async ({ page, context }) => {
    await apriRosata(page)
    await context.setOffline(true)
    await page.getByRole('combobox', { name: 'Periodo' }).selectOption('tutto')
    await expect(page.getByText('12 frecce in 2 simulazioni')).toBeVisible()
  })

  test('niente scorrimento orizzontale a 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 2400 })
    await apriRosata(page)
    expect(await scorreInOrizzontale(page)).toBe(false)
  })

  test('il riepilogo della simulazione ha il centro (rombo) e le due righe', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 3000 })
    await page.goto('/allenamento')
    await page.getByRole('region', { name: 'Giorni' }).getByRole('link').nth(0).waitFor()
    await page.goto(`/allenamento/${giornoFa(2)}`)
    await page.getByRole('region', { name: 'Simulazioni di gara' }).getByRole('link').click()
    const rosata = page.getByRole('region', { name: 'Rosata', exact: true })
    await expect(rosata).toBeVisible()
    await expect(rosata.getByText(/^Centro/)).toBeVisible()
    await expect(rosata.getByText(/^Larghezza/)).toBeVisible()
    await expect(
      page.getByRole('img', { name: 'Bersaglio con 6 frecce e il centro della rosata' }),
    ).toBeVisible()
  })

  for (const tema of TEMI) {
    test(`accessibilità della pagina, tema ${tema.scelta}`, async ({ page }) => {
      await conTema(page, tema.scelta)
      await page.setViewportSize({ width: 390, height: 2400 })
      await apriRosata(page)
      await expect(page.locator('html')).toHaveAttribute('data-theme', tema.attributo)
      await controllaAccessibilita(page)
    })

    test(`accessibilità del riepilogo con la rosata, tema ${tema.scelta}`, async ({ page }) => {
      await conTema(page, tema.scelta)
      await page.setViewportSize({ width: 390, height: 3000 })
      await page.goto(`/allenamento/${giornoFa(2)}`)
      await page.getByRole('region', { name: 'Simulazioni di gara' }).getByRole('link').click()
      await expect(page.getByRole('region', { name: 'Rosata', exact: true })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-theme', tema.attributo)
      await controllaAccessibilita(page)
    })
  }
})
