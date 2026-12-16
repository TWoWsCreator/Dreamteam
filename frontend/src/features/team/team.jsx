import React, { useEffect, useRef, useState } from 'react'
import { CardDialog } from './card-dialog'
import { roles, roleDescription } from './roles'
import { signedPower, starterTeamPower, teamPower } from './power'
import './team.css'

const numberFormat = new Intl.NumberFormat('ru-RU')

function filterByRole(cards, role) {
  return role ? cards.filter((card) => card.role === role) : cards
}

function TeamProgress({ squad, upgrades }) {
  const total = teamPower(squad)
  return <>
    {total !== null && <section className="panel team-progress" aria-label="Сила пятёрки">
      <dl className="team-card-details">
        <div><dt>Общая сила</dt><dd>{total}</dd></div>
        <div><dt>К стартовой пятёрке</dt><dd>{signedPower(total - starterTeamPower)}</dd></div>
        <div><dt>Средняя сила</dt><dd>{numberFormat.format(total / squad.length)}</dd></div>
      </dl>
      <p className="muted">Каждый пункт разницы средней силы даёт до 1 п. п. к шансу выиграть раунд BO3.
        Поправка за карты ограничена 5 п. п. и применяется в следующей серии.</p>
    </section>}
    <details className="panel team-progress">
      <summary>История улучшений</summary>
      {upgrades.length ? <ul>
        {upgrades.map(({ operationId, name, powerBefore, powerAfter, cost }) => <li key={operationId}>
          <strong>{name}</strong> · {powerBefore} → {powerAfter} · {cost} токенов
        </li>)}
      </ul> : <p className="muted">Улучшений пока нет.</p>}
    </details>
  </>
}

export function Team({ players, collection, squadVersion, replacePlayer, initialSection = 'lineup',
  openUpgrade, showUpgradeHint, upgradeHistory = [] }) {
  const [section, setSection] = useState(initialSection)
  const [role, setRole] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [notice, setNotice] = useState('')
  const opener = useRef(null)
  const dialog = useRef(null)

  const squad = players.map((player) => ({ ...player, cardId: player.cardId ?? `starter-${player.slot}` }))
  const cards = collection ?? squad
  const bySlot = new Map(squad.map((card) => [card.cardId, card.slot]))
  const selected = cards.find((card) => card.cardId === selectedId)
  const shown = filterByRole(cards, role)
  const lineup = section === 'lineup'

  useEffect(() => {
    if (selectedId && !dialog.current.open) dialog.current.showModal()
  }, [selectedId])

  function openCard(event, cardId) {
    opener.current = event.currentTarget
    setNotice('')
    setSelectedId(cardId)
  }

  function closeCard() {
    setSelectedId(null)
    opener.current?.focus()
  }

  async function applyReplacement(command) {
    await replacePlayer(command)
    setNotice(`Состав обновлён. Слот ${command.slot}`)
    dialog.current.close()
  }

  return <section className="view team-view">
    <div className="actions team-sections" role="group" aria-label="Раздел команды">
      <button type="button" aria-pressed={lineup} onClick={() => setSection('lineup')}>Пятёрка</button>
      <button type="button" aria-pressed={!lineup} onClick={() => setSection('collection')}>Коллекция</button>
    </div>

    {lineup ? <>
      <h1>{replacePlayer ? 'Текущая пятёрка' : 'Стартовая пятёрка'}</h1>
      <TeamProgress squad={squad} upgrades={upgradeHistory} />
      <ul className="team-grid">
        {squad.map((card) => <li key={card.slot} className="player-card">
          <div className="team-card-heading">
            <div className="player-role">{card.role}</div><span className="muted">Слот {card.slot}</span>
          </div>
          <strong>{card.name}</strong>
          <p>{roleDescription(card)}</p>
          <strong className="player-power">Сила {card.power ?? 'не указана'}</strong>
        </li>)}
      </ul>
    </> : <>
      <h1>Коллекция игроков</h1>
      {showUpgradeHint && <p className="lead">Открой свою карточку и нажми «Улучшить карточку».</p>}
      <div className="team-filters">
        <label className="field">
          Роль игрока
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">Все роли</option>
            {roles.map(([id, description]) => <option key={id} value={id}>{id} · {description}</option>)}
          </select>
        </label>
        {role && <button type="button" onClick={() => setRole('')}>Сбросить фильтр</button>}
      </div>
      <p className="muted team-count" role="status">Показано {shown.length} из {cards.length}</p>
      {shown.length > 0 ? <ul className="team-grid collection-grid" aria-label="Карточки коллекции">
        {shown.map((card) => <li className="panel collection-card" key={card.cardId}>
          <div className="team-card-heading">
            <strong className="player-role">{card.role}</strong>
            <span className={bySlot.has(card.cardId) ? 'team-in-lineup' : 'muted'}>
              {bySlot.has(card.cardId) ? `В пятёрке · слот ${bySlot.get(card.cardId)}` : 'Вне пятёрки'}
            </span>
          </div>
          <strong>{card.name}</strong>
          <p>Редкость: {card.rarity || 'не указана'}</p>
          <strong className="player-power">Сила {card.power ?? 'не указана'}</strong>
          <button type="button" onClick={(event) => openCard(event, card.cardId)}
            aria-label={`Открыть карточку ${card.name}`}>Карточка и сравнение</button>
        </li>)}
      </ul> : <p className="panel">{cards.length ? 'По этой роли карточек нет. Сбрось фильтр или выбери другую роль.' : 'Коллекция пока пуста.'}</p>}
    </>}

    {notice && <p className="team-notice" role="status">{notice}</p>}
    <dialog ref={dialog} className="team-dialog" aria-labelledby="team-card-title" onClose={closeCard}>
      {selected && <CardDialog key={selected.cardId} card={selected} squad={squad} squadVersion={squadVersion}
        onClose={() => dialog.current.close()} onReplace={replacePlayer && applyReplacement}
        onUpgrade={openUpgrade && (() => {
          dialog.current.close()
          openUpgrade(selected.cardId)
        })} />}
    </dialog>
  </section>
}
