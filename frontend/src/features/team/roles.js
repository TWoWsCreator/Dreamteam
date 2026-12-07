export const roles = [
  ['IGL', 'Руководит командой'],
  ['AWP', 'Контролирует дальние позиции'],
  ['Entry', 'Первым выходит на позицию'],
  ['Support', 'Помогает команде занять позицию'],
  ['Lurker', 'Контролирует фланги'],
]

const roleDescriptions = Object.fromEntries(roles)

export function roleDescription(card) {
  return card.description || roleDescriptions[card.role] || 'Описание роли недоступно'
}
