import React, { useRef, useState } from 'react'
import { Team } from '../team/team'
import { previewCollection, previewLineup, replacePreviewCard } from '../team/preview-data'
import { Packs } from './packs'

const offer = {
  id: 'sample',
  name: 'Пак игроков',
  price: 100,
  duplicateTokens: 20,
  odds: [
    { name: 'Обычная', percent: 80 },
    { name: 'Редкая', percent: 20 },
  ],
}
const candidate = { cardId: 'sample-nord', name: 'Норд', role: 'AWP', rarity: 'Редкая', power: 68 }

export function PacksPreview() {
  const [view, setView] = useState('packs')
  const [scenario, setScenario] = useState('card')
  const [balances, setBalances] = useState({ coins: 225, tokens: 0 })
  const [collection, setCollection] = useState(previewCollection)
  const [squad, setSquad] = useState(previewLineup)
  const openings = useRef(new Map())

  async function openPack({ operationId }) {
    const previous = openings.current.get(operationId)
    if (previous) return previous
    if (balances.coins < offer.price) throw new Error('Недостаточно монет.')

    const duplicate = scenario === 'duplicate' || collection.some((card) => card.cardId === candidate.cardId)
    const after = {
      coins: balances.coins - offer.price,
      tokens: balances.tokens + (duplicate ? offer.duplicateTokens : 0),
    }
    const result = duplicate
      ? { kind: 'duplicate', tokens: offer.duplicateTokens, balances: after }
      : { kind: 'card', card: candidate, balances: after }

    openings.current.set(operationId, result)
    setBalances(after)
    if (!duplicate) setCollection((previousCards) => [...previousCards, candidate])
    return result
  }

  async function replacePlayer(command) {
    setSquad(replacePreviewCard(squad, collection, command))
  }

  return <>
    <header><div className="brand"><span aria-hidden="true">D</span>Dreamteam</div></header>
    <main>
      <p className="lead">Предпросмотр. Цены, вероятности и выдача карточек здесь тестовые.</p>
      <div className="actions">
        <button type="button" onClick={() => setView('packs')} aria-pressed={view === 'packs'}>Паки</button>
        <button type="button" onClick={() => setView('collection')} aria-pressed={view === 'collection'}>Команда</button>
      </div>
      <div hidden={view !== 'packs'}>
        <label className="field packs-preview-control">
          Исход для проверки
          <select value={scenario} onChange={(event) => setScenario(event.target.value)}>
            <option value="card">Новая карта</option>
            <option value="duplicate">Дубль</option>
          </select>
        </label>
        <Packs offer={offer} balances={balances} onOpen={openPack} onCollection={() => setView('collection')} />
      </div>
      <div hidden={view !== 'collection'}>
        <Team players={squad.players} collection={collection} squadVersion={squad.version}
          replacePlayer={replacePlayer} initialSection="collection" />
      </div>
    </main>
  </>
}
