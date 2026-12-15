import React from 'react'

const percent = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

function roundScore(rounds) {
  const host = rounds.filter((round) => round.winner === 'host').length
  return `${host}:${rounds.length - host}`
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function MatchAnalysis({ maps, names, winner }) {
  const played = maps.filter(({ result }) => result?.rounds?.length)
  if (!played.length) return null

  const rounds = played.flatMap(({ result }) => result.rounds)
  const known = rounds.filter(({ hostChance }) => Number.isFinite(hostChance))
  const winnerWon = rounds.filter((round) => round.winner === winner).length
  const favoured = known.filter(({ hostChance }) => winner === 'host' ? hostChance > 50 : hostChance < 50)
  const realised = favoured.filter((round) => round.winner === winner).length
  const breakdown = known.filter(({ hostTacticsChance }) => Number.isFinite(hostTacticsChance))
  const averageChance = known.length ? mean(known.map(({ hostChance }) => hostChance)) : null
  const tacticsChance = breakdown.length ? mean(breakdown.map(({ hostTacticsChance }) => hostTacticsChance)) : null
  const cardsDelta = breakdown.length
    ? mean(breakdown.map(({ hostChance, hostTacticsChance }) => hostChance - hostTacticsChance))
    : null

  return <details className="match-analysis">
    <summary>Разбор матча</summary>
    <p>{names[winner]} выиграл {winnerWon} из {rounds.length} раундов и взял {played.filter(({ result }) => result.winner === winner).length} из {played.length} сыгранных карт.</p>
    <ul>
      {played.map(({ id, name, result }) => {
        const firstSide = result.rounds[0].hostSide
        const switchAt = result.rounds.findIndex((round) => round.hostSide !== firstSide)
        return <li key={id}>
          <strong>{name}</strong> · {result.score.host}:{result.score.guest}
          {switchAt > 0 && <span> · до смены сторон {roundScore(result.rounds.slice(0, switchAt))}
            {' · '}после {roundScore(result.rounds.slice(switchAt))}</span>}
        </li>
      })}
    </ul>
    {known.length > 0 && <>
      <p>Средний шанс на раунд по журналу у {names.host} — {percent.format(averageChance)}%.</p>
      {favoured.length > 0 && <p>При расчётном преимуществе {names[winner]} реализовал {realised} из {favoured.length} раундов.</p>}
    </>}
    {breakdown.length > 0 && <p>На раундах с разбивкой по факторам тактики давали {names.host}
      {' '}{percent.format(tacticsChance)}%. Карточки сдвинули оценку в среднем на {cardsDelta > 0 ? '+' : ''}{percent.format(cardsDelta)} п. п. с учётом предела вероятности.</p>}
  </details>
}
