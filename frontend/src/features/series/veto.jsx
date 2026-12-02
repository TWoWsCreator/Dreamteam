import React, { useState } from 'react'

const actionLabels = { ban: 'Бан', pick: 'Пик' }
const actionVerbs = { ban: 'Забанить', pick: 'Выбрать' }

export function Veto({ maps, names, seat, turn, history, onMove, pending = false }) {
  const [selectedId, setSelectedId] = useState(null)
  const yourTurn = turn.seat === seat
  const mapById = Object.fromEntries(maps.map((map) => [map.id, map.name]))
  const historyByMap = Object.fromEntries(history.map((move) => [move.mapId, move]))
  const selected = yourTurn && turn.mapIds.includes(selectedId) && !historyByMap[selectedId]
    ? maps.find((map) => map.id === selectedId)
    : null

  async function submit(event) {
    event.preventDefault()
    if (!selected || pending) return
    const accepted = await onMove(selected.id)
    if (accepted !== false) setSelectedId(null)
  }

  return <>
    <h1>Вето карт</h1>
    <p className="series-turn" role="status">
      {yourTurn ? 'Твой ход' : `Ход игрока ${names[turn.seat]}`} · {actionLabels[turn.action]}
    </p>
    <form className="series-section" onSubmit={submit}>
      <fieldset disabled={pending}>
        <legend>Карты серии</legend>
        <div className="veto-grid">
          {maps.map((map) => {
            const move = historyByMap[map.id]
            const available = yourTurn && turn.mapIds.includes(map.id) && !move
            return <label key={map.id} className="veto-map" data-state={move?.action}>
              <span>
                <strong>{map.name}</strong>
                {move && <small>{actionLabels[move.action]} · {names[move.seat]}</small>}
              </span>
              <input type="radio" name="veto-map" value={map.id} aria-label={map.name}
                checked={selected?.id === map.id} disabled={!available} onChange={() => setSelectedId(map.id)} />
            </label>
          })}
        </div>
      </fieldset>
      <button type="submit" className="primary" disabled={!selected || pending}>
        {pending ? 'Сохраняем ход…' : `${actionVerbs[turn.action]} ${selected?.name ?? 'карту'}`}
      </button>
    </form>
    <section className="panel series-history" aria-labelledby="veto-history">
      <h2 id="veto-history">История вето</h2>
      {history.length === 0
        ? <p className="muted">Ходов пока нет.</p>
        : <ol aria-label="Ходы вето">
          {history.map((move) => <li key={move.mapId}>
            <strong>{mapById[move.mapId]}</strong>
            <span>{actionLabels[move.action]} · {names[move.seat]}</span>
          </li>)}
        </ol>}
    </section>
  </>
}
