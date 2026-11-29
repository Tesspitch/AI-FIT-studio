export const fertilizerRewards = [10, 15, 20, 25, 30, 35, 40]
export const fertilizerPerCare = 25
export const waterPerCare = 20
export const workoutWaterReward = 20

export function getCheckInProgress(days: number) {
  const total = fertilizerRewards.reduce((sum, reward) => sum + reward, 0)
  const received = fertilizerRewards.slice(0, days).reduce((sum, reward) => sum + reward, 0)
  return { days, totalDays: fertilizerRewards.length, received, remaining: total - received }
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
