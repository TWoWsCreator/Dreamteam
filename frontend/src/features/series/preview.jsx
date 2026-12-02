import React, { useState } from 'react'
import { previewMaps, previewPreparation, previewResult, previewTurns } from './preview-data'
import { SeriesHelp, SeriesPreparation, SeriesResult } from './series'
import { Veto } from './veto'
import './series.css'

const names = { host: 'Ведущий', guest: 'Гость' }

export function SeriesPreview() {
  const [history, setHistory] = useState([])
  const [results, setResults] = useState({})
  const [confirmed, setConfirmed] = useState(false)
  const [split, setSplit] = useState(false)
  const available = previewMaps.filter((map) => !history.some((move) => move.mapId === map.id))
  const turn = previewTurns[history.length]
  const score = { host: 0, guest: 0 }
  for (const result of Object.values(results)) score[result.winner] += 1

  const maps = history.filter((move) => move.action === 'pick')
    .map((move) => previewMaps.find((map) => map.id === move.mapId))
    .concat(available)
  const current = maps.find((map) => !results[map.id])
  const winner = Object.keys(score).find((player) => score[player] === 2)
  const stage = turn ? 'veto' : winner ? 'result' : 'preparation'

  function move(mapId) {
    if (!turn || !available.some((map) => map.id === mapId)) return
    setHistory((previous) => [...previous, { ...turn, mapId }])
  }

  function confirmGuest() {
    const mapWinner = split && score.host === 1 && score.guest === 0 ? 'guest' : 'host'
    setResults((previous) => ({ ...previous, [current.id]: previewResult(current, history, mapWinner) }))
    setConfirmed(false)
  }

  function restart() {
    setHistory([])
    setResults({})
    setConfirmed(false)
  }

  return <>
    <header><div className="brand"><span aria-hidden="true">D</span>Dreamteam</div></header>
    <main className="series-flow series-preview">
      <div className="series-preview-bar">
        <div>
          <strong>Предпросмотр BO3</strong>
          <small>Учебный сценарий с тестовыми ходами и результатами.</small>
        </div>
        <SeriesHelp stage={stage} />
      </div>
      {turn && <Veto maps={previewMaps} names={names} seat="host"
        turn={{ ...turn, mapIds: available.map((map) => map.id) }} history={history} onMove={move} />}
      {stage === 'preparation' && <SeriesPreparation map={current} number={Object.keys(results).length + 1}
        {...previewPreparation(current, history)} names={names} score={score} seat="host"
        readiness={[{ seat: 'host', ready: confirmed }, { seat: 'guest', ready: false }]}
        onReady={() => setConfirmed(true)} />}
      {stage === 'result' && <SeriesResult maps={maps.map((map) => ({ ...map, result: results[map.id] }))}
        names={names} score={score} winner={winner} onRestart={restart} teamHref="/?section=team" />}
      {stage !== 'result' && <section className="panel preview-controls" aria-labelledby="preview-controls-title">
        <h2 id="preview-controls-title">Управление предпросмотром</h2>
        <label className="field">
          Сценарий
          <select value={split ? 'split' : 'sweep'} onChange={(event) => setSplit(event.target.value === 'split')}
            disabled={Object.keys(results).length > 0}>
            <option value="sweep">Две карты · 2:0</option>
            <option value="split">Три карты · 2:1</option>
          </select>
        </label>
        {turn?.seat === 'guest' && <button type="button" onClick={() => move(available[0].id)}>Сделать ход за гостя</button>}
        {stage === 'preparation' && <button type="button" disabled={!confirmed} onClick={confirmGuest}>
          Подтвердить за гостя и показать итог карты
        </button>}
        <a className="series-link" href="/">Выйти из предпросмотра</a>
      </section>}
    </main>
  </>
}
