import React from 'react'
import { MatchAnalysis } from './match-analysis'
import { RoundLog } from './round-log'

export function MatchResult({ result, participants, leave }) {
  const names = Object.fromEntries(participants.map(({ seat, name }) => [seat, name]))

  return <section className="view">
    <h1>Итог карты</h1>
    <p className="lead" role="status">Победитель: {names[result.winner]}</p>
    <div className="panel">
      <dl className="scoreboard" aria-label="Счёт Mirage">
        <div><dt>{names.host}</dt><dd>{result.score.host}</dd></div>
        <div><dt>{names.guest}</dt><dd>{result.score.guest}</dd></div>
      </dl>
      <p>Mirage · {result.rounds.length} раундов</p>
      <MatchAnalysis maps={[{ id: 'mirage', name: 'Mirage', result }]} names={names} winner={result.winner} />
      <RoundLog rounds={result.rounds} names={names} />
      <button className="primary" type="button" onClick={leave}>На главную</button>
    </div>
  </section>
}
