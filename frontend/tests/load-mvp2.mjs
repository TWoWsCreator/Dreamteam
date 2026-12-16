import { randomInt, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { request } from '@playwright/test'
import { botToken, initData } from './telegram-fixture.js'

const seconds = Number(process.env.DREAMTEAM_LOAD_SECONDS ?? 600)
if (!botToken || !Number.isInteger(seconds) || seconds < 1 || seconds > 900) {
  throw new Error('Укажи DREAMTEAM_E2E_BOT_TOKEN и длительность 1–900 секунд.')
}

const baseURL = process.env.DREAMTEAM_LOAD_URL ?? 'http://127.0.0.1:8000'
const clients = []
const durations = new Map()
const userStart = randomInt(1_000_000, 900_000_000)
const failures = new Map()

async function json(client, path, method = 'GET', data) {
  const started = performance.now()
  const response = await client.fetch('/api' + path, { method, data, timeout: 5000 })
  try {
    if (!response.ok()) throw Object.assign(new Error(`${method} ${path}: HTTP ${response.status()}`), { status: response.status() })
    return { data: await response.json(), ms: performance.now() - started }
  } finally {
    await response.dispose()
  }
}

async function login(index) {
  const client = await request.newContext({ baseURL })
  clients.push(client)
  await json(client, '/session', 'POST', {
    initData: initData({ id: userStart + index, first_name: `Нагрузка ${index}` }),
  })
  return client
}

async function prepare(client) {
  const { data: { team: [card] } } = await json(client, '/team')
  const { data: { offer } } = await json(client, '/packs')
  let result
  for (let count = 0; count < 2; count++) {
    result = (await json(client, '/packs/open', 'POST', {
      operationId: randomUUID(), offerId: offer.id, expectedPrice: offer.price,
    })).data
  }
  const upgradePath = `/team/cards/${card.cardId}/upgrade`
  if (result.kind === 'duplicate') {
    const { data: { terms } } = await json(client, upgradePath)
    await json(client, upgradePath, 'POST', {
      operationId: randomUUID(), expectedPower: terms.powerBefore, expectedCost: terms.cost,
    })
  }
  return upgradePath
}

async function pair(index) {
  const [host, guest] = await Promise.all([login(index * 2), login(index * 2 + 1)])
  const upgradePaths = await Promise.all([prepare(host), prepare(guest)])
  const { data: lobby } = await json(host, '/lobbies', 'POST', { format: 'bo3' })
  const code = new URL(lobby.inviteUrl).searchParams.get('startapp')
  const lobbyPath = `/lobbies/${lobby.id}`
  await json(guest, '/lobbies/join', 'POST', { code })
  await json(host, lobbyPath + '/ready', 'PUT', { ready: true })
  const { data: { series } } = await json(guest, lobbyPath + '/ready', 'PUT', { ready: true })
  return [host, guest].map((client, player) => ({
    client,
    paths: { lobby: lobbyPath, series: `/series/${series.id}`, team: '/team', packs: '/packs', upgrade: upgradePaths[player] },
  }))
}

async function poll({ client, paths }, deadline) {
  while (performance.now() < deadline) {
    for (const [label, path] of Object.entries(paths)) {
      try {
        const { ms } = await json(client, path)
        if (!durations.has(label)) durations.set(label, [])
        durations.get(label).push(ms)
      } catch (error) {
        const category = error.status ? `HTTP ${error.status}`
          : error.name === 'TimeoutError' || /timeout/i.test(error.message) ? 'timeout' : 'transport'
        const key = `${label}: ${category}`
        failures.set(key, (failures.get(key) ?? 0) + 1)
      }
    }
    await delay(1500)
  }
}

try {
  const sessions = []
  for (let start = 0; start < 15; start += 5) {
    const pairs = await Promise.all(Array.from({ length: 5 }, (_, index) => pair(start + index)))
    sessions.push(...pairs.flat())
  }
  const deadline = performance.now() + seconds * 1000
  await Promise.all(sessions.map((session) => poll(session, deadline)))
  const endpoints = Object.fromEntries([...durations].map(([label, samples]) => {
    samples.sort((first, second) => first - second)
    return [label, { count: samples.length, p95Ms: Math.round(samples[Math.ceil(samples.length * .95) - 1]) }]
  }))
  const errors = [...failures.values()].reduce((total, count) => total + count, 0)
  console.log(JSON.stringify({ users: sessions.length, seconds, errors, failures: Object.fromEntries(failures), endpoints }, null, 2))
  if (errors) process.exitCode = 1
} finally {
  await Promise.all(clients.map((client) => client.dispose()))
}
