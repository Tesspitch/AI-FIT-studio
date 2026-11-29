export const fertilizerRewards = [10, 15, 20, 25, 30, 35, 40]
export const checkInWeekdays = [
  ['จันทร์', 'จ.'], ['อังคาร', 'อ.'], ['พุธ', 'พ.'], ['พฤหัสบดี', 'พฤ.'],
  ['ศุกร์', 'ศ.'], ['เสาร์', 'ส.'], ['อาทิตย์', 'อา.'],
] as const
export const fertilizerPerCare = 25
export const waterPerCare = 20
export const workoutWaterReward = 20

export type WeeklyClaim = { day: number; reward: number }

export function getCheckInProgress(weekday: number, claims: readonly WeeklyClaim[]) {
  const received = claims.reduce((sum, { reward }) => sum + reward, 0)
  const remaining = fertilizerRewards.reduce((sum, reward, index) =>
    index + 1 >= weekday && !claims.some(({ day }) => day === index + 1) ? sum + reward : sum, 0)
  return { days: claims.length, totalDays: fertilizerRewards.length, received, remaining }
}

export function getPlantGrowth(completedCare: number, appliedFertilizer = 0, appliedWater = 0) {
  const fertilizerUnits = completedCare + appliedFertilizer / fertilizerPerCare
  const waterUnits = completedCare + appliedWater / waterPerCare
  const pairedUnits = Math.min(fertilizerUnits, waterUnits)
  const level = Math.floor((1 + Math.sqrt(1 + 8 * pairedUnits)) / 2)
  const previousGoal = level * (level - 1) / 2
  const nextGoal = previousGoal + level
  // Each resource fills half the bar. Points beyond this level carry forward.
  const progress = (Math.min(level, fertilizerUnits - previousGoal) + Math.min(level, waterUnits - previousGoal)) / 2
  const fertilizerNeeded = Math.max(0, (nextGoal - completedCare) * fertilizerPerCare - appliedFertilizer)
  const waterNeeded = Math.max(0, (nextGoal - completedCare) * waterPerCare - appliedWater)
  return { level, progress, goal: level, fertilizerNeeded, waterNeeded }
}
