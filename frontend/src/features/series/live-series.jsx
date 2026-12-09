import React from 'react'
import { mapName } from '../tactics/tactics'
import { SeriesHelp, SeriesPreparation, SeriesResult } from './series'
import { Veto } from './veto'
import './series.css'

const helpStage = { awaiting_veto: 'veto', preparing: 'preparation', finished: 'result' }

export function LiveSeries({
  series, participants, pending, error, onMove, onReady, onRestart, onTeam, closeControls,
}) {
  const { phase, seat, score, veto, preparation, result } = series
  const names = Object.fromEntries(participants.map((player) => [player.seat, player.name]))
  const maps = series.maps.map((entry) => ({
    id: entry.map,
    name: mapName(entry.map),
    result: entry.result,
  }))

  return <section className="view series-flow" aria-busy={pending}>
    {phase === 'awaiting_veto' && <Veto
      key={veto.turn.number}
      maps={veto.mapPool.map((id) => ({ id, name: mapName(id) }))}
      names={names} seat={seat} turn={veto.turn}
      history={veto.history.map((entry) => ({ ...entry, mapId: entry.map }))}
      pending={pending} onMove={(map) => onMove({ turn: veto.turn.number, map })} />}
    {phase === 'preparing' && <SeriesPreparation
      map={{ name: mapName(preparation.map) }}
      number={preparation.number} side={preparation.side} preset={preparation.preset} approach={preparation.approach}
      readiness={preparation.readiness} names={names} score={score} seat={seat}
      playedMaps={maps.filter((map) => map.result)}
      pending={pending} onReady={() => onReady({ number: preparation.number })} />}
    {phase === 'finished' && <SeriesResult
      maps={maps} names={names} score={score} winner={result.winner}
      onRestart={onRestart} restartLabel="Новая игра с другом" onTeam={onTeam} />}
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="actions"><SeriesHelp stage={helpStage[phase]} /></div>
    {closeControls && <div className="actions">{closeControls}</div>}
  </section>
}
