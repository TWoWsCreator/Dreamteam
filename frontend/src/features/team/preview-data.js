export const previewCollection = [
  { cardId: 'captain', name: 'Капитан', role: 'IGL', power: 50, rarity: 'Обычная' },
  { cardId: 'sniper', name: 'Снайпер', role: 'AWP', power: 50, rarity: 'Обычная' },
  { cardId: 'entry', name: 'Первый номер', role: 'Entry', power: 50, rarity: 'Обычная' },
  { cardId: 'support', name: 'Поддержка', role: 'Support', power: 50, rarity: 'Обычная' },
  { cardId: 'lurker', name: 'Луркер', role: 'Lurker', power: 50, rarity: 'Обычная' },
  { cardId: 'route', name: 'Маршрут', role: 'IGL', power: 62, rarity: 'Редкая' },
  { cardId: 'horizon', name: 'Горизонт', role: 'AWP', power: 64, rarity: 'Редкая' },
  { cardId: 'pulse', name: 'Импульс', role: 'Entry', power: 58, rarity: 'Редкая' },
]

export function previewLineup() {
  return {
    version: 1,
    players: previewCollection.slice(0, 5).map((card, index) => ({ ...card, slot: index + 1 })),
  }
}

export function replacePreviewCard(roster, collection, { slot, cardId, expectedVersion }) {
  if (expectedVersion !== roster.version) throw new Error('Состав изменился. Открой сравнение заново.')
  const member = roster.players.find((player) => player.slot === slot)
  const card = collection.find((available) => available.cardId === cardId)
  if (!member || !card || card.role !== member.role) throw new Error('Роль карточки не подходит для слота.')
  if (roster.players.some((player) => player.cardId === cardId)) throw new Error('Карточка уже в пятёрке.')

  return {
    version: roster.version + 1,
    players: roster.players.map((player) => player.slot === slot ? { ...card, slot } : player),
  }
}
