import React, { useEffect, useRef } from 'react'
import { MatchAnalysis } from '../play/match-analysis'
import { RoundLog } from '../play/round-log'
import { approachName, presetName } from '../tactics/tactics'

const helpText = {
  veto: 'На своём ходе выбери карту и подтверди действие. История показывает, кто выбрал или исключил карту.',
  preparation: 'Проверь карту, свою сторону и пресет. Карта начнётся после подтверждения обоих игроков.',
  result: 'Открой сыгранную карту, чтобы увидеть её счёт и журнал раундов.',
}

export function SeriesHelp({ stage }) {
  const dialog = useRef(null)
  const button = useRef(null)

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('dreamteam.series-help') === 'seen') return
    } catch {}
    dialog.current.showModal()
  }, [])

  function close() {
    try {
      window.sessionStorage.setItem('dreamteam.series-help', 'seen')
    } catch {}
    button.current.focus()
  }

  return <>
    <button type="button" ref={button} onClick={() => dialog.current.showModal()}>Как играть</button>
    <dialog ref={dialog} className="series-help" aria-labelledby="series-help-title" onClose={close}>
      <form method="dialog">
        <h2 id="series-help-title">Как играть</h2>
        <p>{helpText[stage]}</p>
        <button type="submit" className="primary">Понятно</button>
        <button type="submit">Пропустить</button>
      </form>
    </dialog>
  </>
}

function SeriesScore({ names, score }) {
  return <dl className="scoreboard" aria-label="Счёт серии">
    <div><dt>{names.host}</dt><dd>{score.host}</dd></div>
    <div><dt>{names.guest}</dt><dd>{score.guest}</dd></div>
  </dl>
}

export function SeriesPreparation({
  map, number, side, preset, approach, names, score, seat, readiness, onReady, pending = false, playedMaps = [],
}) {
  const confirmed = readiness.some((player) => player.seat === seat && player.ready)
  return <>
    <h1>Подготовка к карте</h1>
    <p className="lead">Карта {number} · {map.name}</p>
    <section className="panel series-section">
      <SeriesScore names={names} score={score} />
      <dl className="preparation">
        <div><dt>Карта</dt><dd>{map.name}</dd></div>
        <div><dt>Твоя сторона</dt><dd>{side}</dd></div>
        <div><dt>Твоя тактика</dt><dd>{presetName(preset)}</dd></div>
        {approach && <div><dt>Дополнительный план</dt><dd>{approachName(approach)}</dd></div>}
      </dl>
      <ul className="participants" aria-label="Готовность участников">
        {readiness.map(({ seat, ready }) => <li key={seat}>
          <strong>{names[seat]}</strong>
          <span className={ready ? 'ready' : 'muted'}>{ready ? 'Готов' : 'Не готов'}</span>
        </li>)}
      </ul>
      <button type="button" className="primary" disabled={confirmed || pending} onClick={onReady}>
        {pending ? 'Сохраняем…' : confirmed ? 'Готовность подтверждена' : 'Я готов'}
      </button>
    </section>
    {playedMaps.length > 0 && <section className="panel series-section">
      <h2>Сыгранные карты</h2>
      <SeriesMaps maps={playedMaps} names={names} />
    </section>}
  </>
}

function SeriesMaps({ maps, names }) {
  return <ol className="series-results">
    {maps.map((map) => <li key={map.id}>
      {map.result
        ? <details>
          <summary><strong>{map.name}</strong><span>{map.result.score.host}:{map.result.score.guest}</span></summary>
          <p>Победитель карты: {names[map.result.winner]}</p>
          <RoundLog rounds={map.result.rounds} names={names} />
        </details>
        : <div className="series-unplayed"><strong>{map.name}</strong><span>Не игралась</span></div>}
    </li>)}
  </ol>
}

export function SeriesResult({ maps, names, score, winner, onRestart, teamHref, onTeam, restartLabel = 'Начать заново' }) {
  return <>
    <h1>Итог серии</h1>
    <p className="lead" role="status">Победитель: {names[winner]}</p>
    <section className="panel series-section">
      <SeriesScore names={names} score={score} />
      <MatchAnalysis maps={maps} names={names} winner={winner} />
      <h2>Карты серии</h2>
      <SeriesMaps maps={maps} names={names} />
      <div className="actions">
        <button type="button" className="primary" onClick={onRestart}>{restartLabel}</button>
        {onTeam ? <button type="button" onClick={onTeam}>В команду</button>
          : <a className="series-link" href={teamHref}>В команду</a>}
      </div>
    </section>
  </>
}
