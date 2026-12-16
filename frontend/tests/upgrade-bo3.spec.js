import { execFileSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { botToken, initData, prepareTelegram } from './telegram-fixture'
import { holdResponse } from './delayed-response'

const seed = fileURLToPath(new URL('./seed-pack-duplicates.py', import.meta.url))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const veto = ['Mirage', 'Ancient', 'Nuke', 'Anubis', 'Train', 'Dust II']

test('T13 и T14: дубль, восстановление улучшения и сила пятёрки в BO3', async ({ page, browser }, info) => {
  test.skip(!botToken || !process.env.DREAMTEAM_TEST_DATABASE_URL, 'Нужны токен и PostgreSQL тестового стенда')
  test.setTimeout(60_000)
  const hostId = randomInt(1_000_000, 1_000_000_000)
  const guest = await browser.newPage({ baseURL: info.project.use.baseURL, viewport: page.viewportSize() })

  try {
    await prepareTelegram(page, initData({ id: hostId, first_name: 'Ведущий BO3' }))
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Играй с другом' })).toBeVisible()
    execFileSync(process.env.DREAMTEAM_E2E_PYTHON || 'python', [seed, String(hostId)])
    const { team } = await page.request.get('/api/team').then((reply) => reply.json())
    const card = team[0]

    await test.step('Компенсация за дубль и переключение карточек', async () => {
      await button(page, 'Паки').click()
      await button(page, 'Открыть пак').click()
      await button(page, 'Подтвердить открытие').click()
      await expect(page.getByText('Начислено 20 токенов.')).toBeVisible()
      await button(page, 'Выбрать карту для улучшения').click()
      await button(page, 'Открыть карточку ' + card.name).click()
      const pendingQuote = await holdResponse(page, `/api/team/cards/${card.cardId}/upgrade`)
      await button(page, 'Улучшить карточку').click()
      await expect(await pendingQuote.started).toBeOK()
      await button(page, 'Назад').click()
      await button(page, 'Открыть карточку ' + team[1].name).click()
      await button(page, 'Улучшить карточку').click()
      await expect(page.getByRole('heading', { name: team[1].name, exact: true })).toBeVisible()
      await pendingQuote.release()
      await expect(page.getByRole('heading', { name: team[1].name, exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: card.name, exact: true })).toHaveCount(0)
      await button(page, 'Назад').click()
      await button(page, 'Открыть карточку ' + card.name).click()
      await button(page, 'Улучшить карточку').click()
      await button(page, 'Улучшить').click()
    })

    await test.step('Восстановление улучшения после потери ответа', async () => {
      let command
      const upgradePath = `/api/team/cards/${card.cardId}/upgrade`
      await page.route('**' + upgradePath, async (route) => {
        if (route.request().method() !== 'POST') return route.continue()
        command = route.request().postDataJSON()
        await expect(await route.fetch()).toBeOK()
        await route.abort()
      })
      await button(page, 'Подтвердить улучшение').click()
      await expect(button(page, 'Повторить запрос')).toBeVisible()
      await page.reload()
      await expect(page.getByText('Сила повышена до 60.')).toBeVisible()
      await expect(button(page, 'Улучшить')).toBeDisabled()
      const replay = await page.request.post(upgradePath, { data: command })
      await expect(replay).toBeOK()
      expect(await replay.json()).toMatchObject({ card: { power: 60 }, balances: { coins: 100, tokens: 0 } })
      await button(page, 'Назад').click()
      await expect(page.locator('.player-card').filter({ hasText: card.name })).toContainText('Сила 60')
      const progress = page.getByRole('region', { name: 'Сила пятёрки' })
      await expect(progress).toContainText('260')
      await expect(progress).toContainText('+10')
      await button(page, 'Пятёрка').click()
      await page.getByText('История улучшений', { exact: true }).click()
      await expect(page.getByText('50 → 60 · 20 токенов')).toBeVisible()
    })

    await test.step('BO3 с улучшенной пятёркой', async () => {
      await button(page, 'Играть').click()
      await button(page, 'Начать BO3').click()
      const invitation = await page.getByLabel('Ссылка для друга').inputValue()
      const code = new URL(invitation).searchParams.get('startapp')
      const lobbyPath = `/api/lobbies/${code.split('_')[0]}`
      await prepareTelegram(guest, initData({ id: hostId + 1_000_000_000, first_name: 'Гость BO3' }, code))
      await guest.goto('/')
      await expect(guest.getByRole('heading', { name: 'Лобби друга' })).toBeVisible()
      await button(page, 'Я готов').click()
      await button(guest, 'Я готов').click()
      for (const player of [page, guest]) await button(player, 'Пропустить').click()

      for (const [index, map] of veto.entries()) {
        const player = index % 2 === 0 ? page : guest
        await player.getByRole('radio', { name: map, exact: true }).check()
        const stale = index === 0 ? await holdResponse(page, lobbyPath) : null
        if (stale) await expect(await stale.started).toBeOK()
        await button(player, (index === 2 || index === 3 ? 'Выбрать ' : 'Забанить ') + map).click()
        if (stale) {
          const history = page.getByRole('list', { name: 'Ходы вето' })
          await expect(history).toContainText('Mirage')
          await stale.release()
          await expect(history).toContainText('Mirage')
        }
      }

      const readSeries = async () => (await page.request.get(lobbyPath).then((reply) => reply.json())).series
      for (let number = 1; number <= 3; number++) {
        for (const player of [page, guest]) {
          await expect(player.getByText(new RegExp(`^Карта ${number} ·`))).toBeVisible()
          await button(player, 'Я готов').click()
        }
        await expect.poll(async () => (await readSeries()).maps[number - 1].result?.rounds[0]?.hostChance).toBe(52)
        if ((await readSeries()).phase === 'finished') break
      }

      const series = await readSeries()
      expect(series.rulesVersion).toBe('bo3-v3')
      expect(Math.max(series.score.host, series.score.guest)).toBe(2)
      for (const player of [page, guest]) {
        await expect(player.getByRole('heading', { name: 'Итог серии' })).toBeVisible()
        await expect(player.locator('.scoreboard dd')).toHaveText([String(series.score.host), String(series.score.guest)])
      }
      await page.getByText('Разбор матча', { exact: true }).click()
      await expect(page.getByText(/Карточки сдвинули оценку в среднем на \+2 п\. п/)).toBeVisible()
      const pack = await page.request.get('/api/packs').then((reply) => reply.json())
      expect(pack.balances).toEqual({ coins: 100, tokens: 0 })
    })

  } finally {
    await guest.close()
  }
})
