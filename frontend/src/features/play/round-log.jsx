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
      </li>)}
    </ol>
  </details>
}
