const starterPower = 50
const lineupSize = 5

export const starterTeamPower = starterPower * lineupSize

export function teamPower(players) {
  if (players.length !== lineupSize || players.some(({ power }) => !Number.isFinite(power))) return null
  return players.reduce((sum, { power }) => sum + power, 0)
}

export function signedPower(change) {
  return change > 0 ? `+${change}` : String(change)
}
