import { expect, type Page, test } from '@playwright/test'

/** Everyday board use that only goes wrong in a real browser. Stays offline. */

async function openBoard(page: Page, items: readonly string[] = []) {
  await page.goto('/')
  await page.locator('#start-title').fill('Fruit')
  await page.keyboard.press('Enter')
  await expect(page.locator('#quick-add')).toBeVisible()
  if (!items.length) return
  await page.locator('#quick-add').fill(items.join('\n'))
  await page.locator('#quick-add').press('Enter')
  await expect(page.locator('[data-item-id]')).toHaveCount(items.length)
}

const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })

test('the filter stays while it hides items, however few are left', async ({ page }) => {
  await openBoard(page, ['Apple', 'Banana', 'Cherry', 'Damson', 'Elderberry', 'Fig', 'Grape'])
  const filter = page.getByLabel('Filter unranked items')
  await filter.fill('apple')
  await expect(page.locator('[data-item-id]')).toHaveCount(1)
  await page.locator('[data-item-id]').focus()
  await page.keyboard.press('1')
  await expect(page.getByText('No unranked items match')).toBeVisible()

  await filter.fill('')
  await expect(page.locator('[data-item-id]')).toHaveCount(7)
  await expect(filter).toHaveCount(0)
})

test('dragging through the colour picker is one undo step', async ({ page }) => {
  await openBoard(page, ['Apple'])
  await page.getByRole('button', { name: 'Tier S settings' }).click()
  const picker = page.getByLabel('Custom colour').first()
  const before = await picker.inputValue()
  await picker.evaluate((el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    for (let i = 0; i < 120; i++) {
      set?.call(el, `#${(0x100000 + i * 997).toString(16)}`)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  expect(await picker.inputValue()).not.toBe(before)
  await page.keyboard.press('Escape')

  await undo(page).click()
  await expect(picker).toHaveValue(before)
  await expect(page.locator('[data-item-id]')).toHaveCount(1)
  await undo(page).click()
  await expect(page.locator('[data-item-id]')).toHaveCount(0)
})

test('search does not claim "nothing found" before it has asked', async ({ page }) => {
  await openBoard(page)
  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route(/^https:\/\/[a-z-]+\.wikipedia\.org\//, async (route) => {
    await held
    await route.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } })
  })
  await page.getByRole('button', { name: 'Search', exact: true }).first().click()
  const nothing = page.getByText('Nothing found')
  const asked = page.waitForRequest(/^https:\/\/[a-z-]+\.wikipedia\.org\//)
  await page.getByLabel('Search images').fill('cat')
  expect(await nothing.count()).toBe(0)
  await asked
  expect(await nothing.count()).toBe(0)
  answer()
  await expect(nothing).toBeVisible()
})

test.describe('when part of the app fails to load', () => {
  test('a board page offers a reload that recovers', async ({ page }) => {
    await page.goto('/')
    await page.route('**/assets/BoardPage-*.js', (route) => route.fulfill({ status: 404 }))
    await page.locator('#start-title').fill('Fruit')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: "This page didn't load." })).toBeVisible()

    await page.unroute('**/assets/BoardPage-*.js')
    await page.getByRole('button', { name: 'Reload' }).click()
    await expect(page.locator('#quick-add')).toBeVisible()
  })

  test('a dialog fails on its own and keeps the board and its latest edit', async ({ page }) => {
    await page.route('**/assets/ExportDialog-*.js', (route) => route.fulfill({ status: 404 }))
    await openBoard(page, ['Apple'])
    await page.getByRole('button', { name: /^Export/ }).click()
    const dialog = page.getByRole('dialog', { name: "This part didn't load" })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('[data-item-id]')).toHaveCount(1)

    await page.getByRole('button', { name: /^Export/ }).click()
    await dialog.getByRole('button', { name: 'Reload' }).click()
    await expect(page.locator('#quick-add')).toBeVisible()
    await expect(page.locator('[data-item-id]')).toHaveCount(1)
  })
})
