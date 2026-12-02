export const previewMaps = [
  { id: 'ancient', name: 'Ancient' },
  { id: 'anubis', name: 'Anubis' },
  { id: 'dust2', name: 'Dust II' },
  { id: 'inferno', name: 'Inferno' },
  { id: 'mirage', name: 'Mirage' },
  { id: 'nuke', name: 'Nuke' },
  { id: 'train', name: 'Train' },
]

export const previewTurns = [
  { seat: 'host', action: 'ban' },
  { seat: 'guest', action: 'ban' },
  { seat: 'host', action: 'pick' },
  { seat: 'guest', action: 'pick' },
  { seat: 'host', action: 'ban' },
  { seat: 'guest', action: 'ban' },
]

const otherSeat = { host: 'guest', guest: 'host' }
const presets = {
  host: { T: 'balanced', CT: 'hold' },
  guest: { T: 'fast', CT: 'balanced' },
}

export function previewPreparation(map, history) {
  const side = history.some((move) => move.mapId === map.id && move.action === 'pick' && move.seat === 'guest')
    ? 'CT'
    : 'T'
  return { side, preset: presets.host[side] }
}

export function previewResult(map, history, winner) {
  const { side } = previewPreparation(map, history)
  const loser = otherSeat[winner]
  const score = { [winner]: 13, [loser]: 8 }
  const roundWinners = [
    ...Array.from({ length: score[loser] }, () => [winner, loser]).flat(),
    ...Array(score[winner] - score[loser]).fill(winner),
  ]
  const rounds = roundWinners.map((roundWinner, index) => {
    const hostSide = index < 12 ? side : side === 'T' ? 'CT' : 'T'
    const guestSide = hostSide === 'T' ? 'CT' : 'T'
    return {
      number: index + 1,
      winner: roundWinner,
      hostSide,
      guestSide,
      hostPreset: presets.host[hostSide],
      guestPreset: presets.guest[guestSide],
    }
  })
  return { score, rounds, winner }
}
