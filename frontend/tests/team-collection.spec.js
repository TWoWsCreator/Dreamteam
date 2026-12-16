import { execFileSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { botToken, initData, prepareTelegram } from './telegram-fixture'

const seedPath = fileURLToPath(new URL('./seed-team.py', import.meta.url))

test('T10: коллекция, отмена, конфликт версии и сохранённая замена в лобби BO3', async ({ page, browser }, info) => {
  test.skip(!botToken || !process.env.DREAMTEAM_TEST_DATABASE_URL, 'Нужны токен и PostgreSQL тестового стенда')
  const hostId = randomInt(1_000_000, 1_000_000_000)
  const guest = await browser.newPage({ viewport: page.viewportSize() })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const marks = (name) => page.locator('.collection-card').filter({ hasText: name })
  const state = async () => {
    const response = await page.request.get('/api/team')
    await expect(response).toBeOK()
    return response.json()
  }

  try {
    await prepareTelegram(page, initData({ id: hostId, first_name: 'Ведущий' }))
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Играй с другом' })).toBeVisible()
    execFileSync(process.env.DREAMTEAM_E2E_PYTHON || 'python', [seedPath, String(hostId)])

    await button('Играть с другом').click()
    await button('Начать BO3').click()
    const field = page.getByLabel('Ссылка для друга')
    const invitation = await field.inputValue()
    const code = new URL(invitation).searchParams.get('startapp')
    await prepareTelegram(guest, initData({ id: hostId + 1_000_000_000, first_name: 'Гость' }, code))
    await guest.goto(info.project.use.baseURL)
    await expect(guest.getByRole('heading', { name: 'Лобби друга' })).toBeVisible()

    await test.step('Фильтр и возврат ко всей коллекции', async () => {
      await button('Команда').click()
      await button('Коллекция').click()
      await page.getByLabel('Роль игрока').selectOption('AWP')
      await expect(page.locator('.collection-card')).toHaveCount(3)
      await button('Сбросить фильтр').click()
      await expect(page.locator('.collection-card')).toHaveCount(7)
      await page.getByLabel('Роль игрока').selectOption('AWP')
    })

    await test.step('Отмена, конфликт версии и подтверждение замены', async () => {
      const before = await state()
      await button('Открыть карточку Горизонт').click()
      const comparisonCurrent = page.getByRole('region', { name: 'Игрок в составе' })
      const comparisonCandidate = page.getByRole('region', { name: 'Кандидат' })
      await expect(comparisonCurrent).toBeVisible()
      await expect(comparisonCandidate).toContainText('Горизонт')
      const [currentBox, candidateBox] = await Promise.all([comparisonCurrent.boundingBox(), comparisonCandidate.boundingBox()])
      expect(candidateBox.x).toBeGreaterThan(currentBox.x)
      expect(candidateBox.y).toBeCloseTo(currentBox.y)
      await expect(comparisonCandidate.locator('[data-difference]')).toHaveCount(2)
      await expect(page.getByText('Разница силы: +14')).toBeVisible()
      await expect(page.getByText('Сила пятёрки после замены: 250 → 264')).toBeVisible()
      await button('Заменить игрока').click()
      await button('Отмена').click()
      expect(await state()).toEqual(before)

      await button('Заменить игрока').click()
      const vector = before.collection.find((card) => card.name === 'Вектор')
      const competing = await page.request.put('/api/team/slots/2', {
        data: { cardId: vector.cardId, expectedVersion: before.squadVersion },
      })
      expect(competing.ok()).toBeTruthy()
      await button('Подтвердить замену').click()
      await expect(page.getByRole('alert')).toContainText('Состав изменился')
      await expect(page.getByRole('region', { name: 'Игрок в составе' })).toContainText('Вектор')
      await button('Отмена').click()
      await button('Заменить игрока').click()
      await button('Подтвердить замену').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(marks('Горизонт')).toContainText('В пятёрке · слот 2')
      await expect(marks('Вектор')).toContainText('Вне пятёрки')
    })

    await test.step('Восстановление состава и лобби BO3', async () => {
      await page.reload()
      await expect(field).toHaveValue(invitation)
      await button('Команда').click()
      await expect(page.locator('.player-card').filter({ hasText: 'Горизонт' })).toContainText('Сила 64')
      await button('Играть').click()
      await button('Я готов').click()
      await guest.getByRole('button', { name: 'Я готов', exact: true }).click()
      for (const participant of [page, guest]) {
        await participant.getByRole('button', { name: 'Пропустить', exact: true }).click()
        await expect(participant.getByRole('heading', { name: 'Вето карт' })).toBeVisible()
      }
    })

  } finally {
    await guest.close()
  }
})
