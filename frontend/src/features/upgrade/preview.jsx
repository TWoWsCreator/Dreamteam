import React, { useState } from 'react'
import { previewCollection } from '../team/preview-data'
import { Upgrade } from './upgrade'

const cards = previewCollection.slice(0, 5)
const cost = 20
const cap = 60

export function UpgradePreview() {
  const [collection, setCollection] = useState(cards)
  const [cardId, setCardId] = useState(cards[0].cardId)
  const [balances, setBalances] = useState({ coins: 0, tokens: 20 })
  const card = collection.find((item) => item.cardId === cardId)
  const terms = { powerBefore: card.power, powerAfter: Math.min(cap, card.power + 10), cost, cap }
  const unavailableReason = card.power >= cap
    ? 'У этой карточки максимальная сила.'
    : balances.tokens < cost ? 'Недостаточно токенов.' : null

  async function upgrade(_, command) {
    if (unavailableReason || command.expectedPower !== card.power || command.expectedCost !== cost) {
      throw Object.assign(new Error(unavailableReason || 'Сила карточки изменилась.'), { status: 409 })
    }
    const updatedCard = { ...card, power: terms.powerAfter }
    const updatedBalances = { ...balances, tokens: balances.tokens - cost }
    setCollection((current) => current.map((item) => item.cardId === cardId ? updatedCard : item))
    setBalances(updatedBalances)
    return { card: updatedCard, balances: updatedBalances }
  }

  return <>
    <header><div className="brand"><span aria-hidden="true">D</span>Dreamteam</div></header>
    <main>
      <p className="lead">Предпросмотр улучшения с тестовыми данными.</p>
      <label className="field">
        Карточка
        <select value={cardId} onChange={(event) => setCardId(event.target.value)}>
          {collection.map((item) => <option key={item.cardId} value={item.cardId}>{item.name}</option>)}
        </select>
      </label>
      <Upgrade key={cardId} quote={{ card, terms, balances, unavailableReason }} onUpgrade={upgrade} />
    </main>
  </>
}
