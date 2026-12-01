export const expPerCare = 5
export const dailyExpLimit = 15
const levels = [
  { exp: 0, name: 'เมล็ดพันธุ์' }, { exp: 15, name: 'ต้นกล้า' }, { exp: 30, name: 'ต้นอ่อน' },
  { exp: 60, name: 'ต้นไม้เติบโต' }, { exp: 105, name: 'ต้นไม้สมบูรณ์' },
]
export const checkInWeekdays = [
  ['จันทร์', 'จ.'], ['อังคาร', 'อ.'], ['พุธ', 'พ.'], ['พฤหัสบดี', 'พฤ.'],
  ['ศุกร์', 'ศ.'], ['เสาร์', 'ส.'], ['อาทิตย์', 'อา.'],
] as const
export function getCheckInProgress(weekday: number, claims: readonly number[]) {
  const remaining = checkInWeekdays.filter((_, index) => index + 1 >= weekday && !claims.includes(index + 1)).length
  return { days: claims.length, totalDays: checkInWeekdays.length, received: claims.length, remaining }
}

export function getPlantGrowth(exp: number) {
  const level = levels.filter((stage) => exp >= stage.exp).length
  const stage = levels[level - 1]
  const next = levels[level]
  return {
    level, name: stage.name, remaining: next ? next.exp - exp : 0,
    progress: next ? exp - stage.exp : 1,
    goal: next ? next.exp - stage.exp : 1,
  }
}
