import React, { useState } from 'react'
import { Team } from './team'

const collection = [
  { cardId: 'captain', name: 'Капитан', role: 'IGL', power: 50, rarity: 'Обычная' },
  { cardId: 'sniper', name: 'Снайпер', role: 'AWP', power: 50, rarity: 'Обычная' },
  { cardId: 'entry', name: 'Первый номер', role: 'Entry', power: 50, rarity: 'Обычная' },
  { cardId: 'support', name: 'Поддержка', role: 'Support', power: 50, rarity: 'Обычная' },
  { cardId: 'lurker', name: 'Луркер', role: 'Lurker', power: 50, rarity: 'Обычная' },
  { cardId: 'route', name: 'Маршрут', role: 'IGL', power: 62, rarity: 'Редкая' },
  { cardId: 'horizon', name: 'Горизонт', role: 'AWP', power: 64, rarity: 'Редкая' },
  { cardId: 'pulse', name: 'Импульс', role: 'Entry', power: 58, rarity: 'Редкая' },
]

export function CollectionPreview() {
  const [roster, setRoster] = useState({
    version: 1,
    players: collection.slice(0, 5).map((card, index) => ({ ...card, slot: index + 1 })),
  })

  async function replacePlayer({ slot, cardId, expectedVersion }) {
    if (expectedVersion !== roster.version) throw new Error('Состав изменился. Открой сравнение заново.')
    const member = roster.players.find((player) => player.slot === slot)
    const candidate = collection.find((card) => card.cardId === cardId)
    if (!member || !candidate || member.role !== candidate.role) throw new Error('Роль карточки не подходит для слота.')
    if (roster.players.some((player) => player.cardId === cardId)) throw new Error('Карточка уже в пятёрке.')

    setRoster({
      version: roster.version + 1,
      players: roster.players.map((player) => player.slot === slot ? { ...candidate, slot } : player),
    })
  }

  return <>
    <header><div className="brand"><span aria-hidden="true">D</span>Dreamteam</div></header>
    <main>
      <p className="lead">Предпросмотр. Используются тестовые карточки. Замена действует до обновления страницы.</p>
      <Team players={roster.players} collection={collection} squadVersion={roster.version}
        replacePlayer={replacePlayer} initialSection="collection" />
    </main>
  </>
}
