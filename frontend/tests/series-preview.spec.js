import { expect, test } from '@playwright/test'

async function openPreview(page) {
  await page.goto('/?preview=series')
  await page.getByRole('button', { name: 'Пропустить' }).click()
}

async function completeVeto(page) {
  const guest = page.getByRole('button', { name: 'Сделать ход за гостя' })
  await page.getByRole('radio', { name: 'Mirage' }).check()
  await page.getByRole('button', { name: 'Забанить Mirage' }).click()
  await guest.click()
  await page.getByRole('radio', { name: 'Nuke' }).check()
  await page.getByRole('button', { name: 'Выбрать Nuke' }).click()
  await guest.click()
  await page.getByRole('radio', { name: 'Train' }).check()
  await page.getByRole('button', { name: 'Забанить Train' }).click()
  await guest.click()
}

async function completeMap(page) {
  const guestReady = page.getByRole('button', { name: 'Подтвердить за гостя и показать итог карты' })
  await expect(guestReady).toBeDisabled()
  await page.getByRole('button', { name: 'Я готов', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Готовность подтверждена' })).toBeDisabled()
  await guestReady.click()
}

test('вето сохраняет выбор после справки и блокирует ход за соперника', async ({ page }) => {
  await openPreview(page)
  const help = page.getByRole('button', { name: 'Как играть' })
  const mirage = page.getByRole('radio', { name: 'Mirage' })
  await expect(help).toBeFocused()
  await expect(page.getByRole('radio')).toHaveCount(7)
  await mirage.focus()
  await page.keyboard.press('Space')
  await help.click()
  await page.keyboard.press('Escape')
  await expect(help).toBeFocused()
  await expect(mirage).toBeChecked()
  await page.getByRole('button', { name: 'Забанить Mirage' }).click()
  await expect(page.getByRole('status')).toHaveText('Ход игрока Гость · Бан')
  await expect(page.getByRole('list', { name: 'Ходы вето' })).toContainText('Mirage')
  for (const radio of await page.getByRole('radio').all()) await expect(radio).toBeDisabled()
  await page.getByRole('button', { name: 'Сделать ход за гостя' }).click()
  await expect(mirage).toBeDisabled()
  await expect(page.getByRole('radio', { name: 'Nuke' })).toBeEnabled()
})

test('при 2:0 третья карта остаётся без журнала', async ({ page }) => {
  await openPreview(page)
  await completeVeto(page)
  await expect(page.getByText('Карта 1 · Nuke')).toBeVisible()
  await expect(page.locator('.preparation')).toContainText('Баланс')
  await completeMap(page)
  await expect(page.getByText('Карта 2 · Anubis')).toBeVisible()
  await expect(page.locator('.preparation')).toContainText('CT')
  await expect(page.locator('.preparation')).toContainText('Выжидание')
  await completeMap(page)

  await expect(page.getByRole('heading', { name: 'Итог серии' })).toBeVisible()
  await expect(page.locator('.scoreboard dd')).toHaveText(['2', '0'])
  await expect(page.getByText('Не игралась')).toBeVisible()
  await expect(page.locator('.series-results > li > details')).toHaveCount(2)
  await page.locator('.series-results').getByText('Nuke', { exact: true }).click()
  await page.getByText('Раунды', { exact: true }).filter({ visible: true }).click()
  await expect(page.locator('.round-log li').filter({ visible: true })).toHaveCount(21)
})

test('при 1:1 открывается подготовка третьей карты', async ({ page }) => {
  await openPreview(page)
  await page.getByLabel('Сценарий').selectOption('split')
  await completeVeto(page)
  await completeMap(page)
  await completeMap(page)
  await expect(page.getByText('Карта 3 · Inferno')).toBeVisible()
  await expect(page.locator('.scoreboard dd')).toHaveText(['1', '1'])
  await completeMap(page)
  await expect(page.locator('.scoreboard dd')).toHaveText(['2', '1'])
  await expect(page.getByText('Не игралась')).toHaveCount(0)
  await expect(page.locator('.series-results > li > details')).toHaveCount(3)
  await page.getByRole('button', { name: 'Начать заново' }).click()
  await expect(page.getByRole('heading', { name: 'Вето карт' })).toBeVisible()
})
