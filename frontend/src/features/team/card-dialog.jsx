import React, { useRef, useState } from 'react'
import { roleDescription } from './roles'

function CardDetails({ card }) {
  return <dl className="team-card-details">
    <div><dt>Роль</dt><dd>{card.role}</dd></div>
    <div><dt>Редкость</dt><dd>{card.rarity || 'Не указана'}</dd></div>
    <div><dt>Сила</dt><dd>{card.power ?? 'Не указана'}</dd></div>
  </dl>
}

export function CardDialog({ card, squad, squadVersion, onClose, onReplace, onUpgrade }) {
  const [mode, setMode] = useState('details')
  const [slot, setSlot] = useState(squad.find((member) => member.role === card.role)?.slot ?? squad[0]?.slot)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const confirmation = useRef(null)
  const current = squad.find((member) => member.slot === slot)
  const canReplace = current && current.role === card.role && !squad.some((member) => member.cardId === card.cardId)
  const powerDelta = Number.isFinite(card.power) && Number.isFinite(current?.power)
    ? card.power - current.power
    : null

  async function confirmReplacement() {
    if (!canReplace || pending || !onReplace) return
    setPending(true)
    setError('')
    try {
      await onReplace({ slot, cardId: card.cardId, expectedVersion: confirmation.current })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  function cancelConfirmation() {
    setError('')
    setMode('compare')
  }

  function showConfirmation() {
    confirmation.current = squadVersion
    setError('')
    setMode('confirm')
  }

  return <div className="team-dialog-content" onKeyDown={(event) => {
    if (pending && event.key === 'Escape') event.preventDefault()
  }}>
    <div className="team-card-heading">
      <h2 id="team-card-title">{card.name}</h2>
      <button type="button" disabled={pending} onClick={onClose}>Закрыть</button>
    </div>
    {mode === 'details' ? <>
      <p>{roleDescription(card)}</p>
      <CardDetails card={card} />
      <div className="actions">
        {squad.length > 0 && <button type="button" onClick={() => setMode('compare')}>Сравнить с пятёркой</button>}
        {onUpgrade && <button type="button" onClick={onUpgrade}>Улучшить карточку</button>}
      </div>
    </> : <>
      {mode === 'compare' && <label className="field">
        Слот для сравнения
        <select value={slot} onChange={(event) => setSlot(Number(event.target.value))}>
          {squad.map((member) => <option key={member.slot} value={member.slot}>
            {member.slot} · {member.role} · {member.name}
          </option>)}
        </select>
      </label>}
      {current && <div className="team-comparison">
        <section className="panel" aria-label="Игрок в составе">
          <p className="muted">Сейчас · слот {slot}</p>
          <strong>{current.name}</strong>
          <CardDetails card={current} />
        </section>
        <section className="panel" aria-label="Кандидат">
          <p className="muted">Карточка для замены</p>
          <strong>{card.name}</strong>
          <CardDetails card={card} />
        </section>
      </div>}
      {powerDelta !== null && <p>Разница силы: {powerDelta > 0 ? '+' : ''}{powerDelta}</p>}
      {mode === 'compare' && <div className="actions">
        <button type="button" onClick={() => setMode('details')}>К карточке</button>
        {onReplace && <button type="button" className="primary" disabled={!canReplace}
          onClick={showConfirmation}>Заменить игрока</button>}
      </div>}
      {mode === 'compare' && onReplace && !canReplace && <p className="muted">
        {squad.some((member) => member.cardId === card.cardId) ? 'Карточка уже в пятёрке.' : 'Роль карточки не подходит для слота.'}
      </p>}
      {mode === 'confirm' && current && <p>
        В пятёрке: <strong>{current.name}</strong> → <strong>{card.name}</strong>.
      </p>}
      {mode === 'confirm' && <div className="actions">
        <button type="button" className="primary" disabled={pending}
          onClick={confirmReplacement}>Подтвердить замену</button>
        <button type="button" disabled={pending} onClick={cancelConfirmation}>Отмена</button>
      </div>}
    </>}
    {error && <p className="alert" role="alert">{error}</p>}
  </div>
}
