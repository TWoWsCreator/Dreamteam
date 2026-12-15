import React from 'react'
import { approachName, presetName } from '../tactics/tactics'

const percent = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

export function RoundLog({ rounds, names }) {
  return <details className="round-log">
    <summary>Раунды</summary>
    <ol>
      {rounds.map((round) => <li key={round.number}>
        <strong>{names[round.winner]}</strong>
        <small>{round.hostSide} · {presetName(round.hostPreset)} / {round.guestSide} · {presetName(round.guestPreset)}</small>
        {round.hostChance !== undefined && <small>
          {approachName(round.hostApproach)} / {approachName(round.guestApproach)}
          {' · '}{names.host} {percent.format(round.hostChance)}% / {names.guest} {percent.format(100 - round.hostChance)}%
        </small>}
        {Number.isFinite(round.hostTacticsChance) && <small>
          Шанс {names.host} по тактикам: {percent.format(round.hostTacticsChance)}%
          {' · '}поправка за карты: {round.hostChance > round.hostTacticsChance ? '+' : ''}
          {percent.format(round.hostChance - round.hostTacticsChance)} п. п.
        </small>}
      </li>)}
    </ol>
  </details>
}
