import React from 'react'
import { presetName } from '../tactics/tactics'

export function RoundLog({ rounds, names }) {
  return <details className="round-log">
    <summary>Раунды</summary>
    <ol>
      {rounds.map((round) => <li key={round.number}>
        <strong>{names[round.winner]}</strong>
        <small>{round.hostSide} · {presetName(round.hostPreset)} / {round.guestSide} · {presetName(round.guestPreset)}</small>
      </li>)}
    </ol>
  </details>
}
