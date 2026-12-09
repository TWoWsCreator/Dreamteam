import { createHmac } from 'node:crypto'

export const botToken = process.env.DREAMTEAM_E2E_BOT_TOKEN

export function initData(user, invitation) {
  const fields = {
    auth_date: Math.floor(Date.now() / 1000).toString(),
    user: JSON.stringify(user),
  }
  if (invitation) fields.start_param = invitation
  const check = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join('\n')
  const key = createHmac('sha256', 'WebAppData').update(botToken).digest()
  return new URLSearchParams({
    ...fields,
    hash: createHmac('sha256', key).update(check).digest('hex'),
  }).toString()
}

export async function prepareTelegram(page, data = '') {
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.Telegram = { WebApp: { initData: window.testInitData, ready() {} } };',
  }))
  await page.addInitScript((init) => { window.testInitData = init }, data)
}
