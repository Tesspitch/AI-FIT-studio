import { describe, expect, it } from 'vitest'
import { fertilizerRewards, getCheckInProgress, getPlantGrowth } from './garden-growth'

describe('garden balance', () => {
  it('funds seven care actions in a complete check-in cycle', () => {
    expect(fertilizerRewards).toEqual([10, 15, 20, 25, 30, 35, 40])
    expect(fertilizerRewards.reduce((sum, reward) => sum + reward, 0)).toBe(7 * 25)
  })

  it('shows the earned and remaining fertilizer across the whole check-in cycle', () => {
    expect(getCheckInProgress(0)).toEqual({ days: 0, totalDays: 7, received: 0, remaining: 175 })
    expect(getCheckInProgress(2)).toEqual({ days: 2, totalDays: 7, received: 25, remaining: 150 })
    expect(getCheckInProgress(7)).toEqual({ days: 7, totalDays: 7, received: 175, remaining: 0 })
  })

  it('starts a fresh growth bar at each level and keeps growing past the first stages', () => {
    expect(getPlantGrowth(0)).toMatchObject({ level: 1, progress: 0, goal: 1 })
    expect(getPlantGrowth(1)).toMatchObject({ level: 2, progress: 0, goal: 2 })
    expect(getPlantGrowth(2)).toMatchObject({ level: 2, progress: 1, goal: 2 })
    expect(getPlantGrowth(3)).toMatchObject({ level: 3, progress: 0, goal: 3 })
    expect(getPlantGrowth(15)).toMatchObject({ level: 6, progress: 0, goal: 6 })
  })

  it('moves the growth bar immediately when either resource is applied', () => {
    expect(getPlantGrowth(0, 10, 0)).toMatchObject({ level: 1, progress: 0.2, goal: 1, fertilizerNeeded: 15, waterNeeded: 20 })
    expect(getPlantGrowth(0, 0, 10)).toMatchObject({ level: 1, progress: 0.25, goal: 1 })
    expect(getPlantGrowth(0, 10, 20)).toMatchObject({ level: 1, progress: 0.7, goal: 1 })
  })

  it('requires both resources to level up and carries surplus into the next level', () => {
    expect(getPlantGrowth(0, 50, 0)).toMatchObject({ level: 1, progress: 0.5, goal: 1, fertilizerNeeded: 0, waterNeeded: 20 })
    expect(getPlantGrowth(0, 50, 20)).toMatchObject({ level: 2, progress: 0.5, goal: 2, fertilizerNeeded: 25, waterNeeded: 40 })
    expect(getPlantGrowth(0, 50, 40)).toMatchObject({ level: 2, progress: 1, goal: 2 })
    expect(getPlantGrowth(2, 25, 20)).toMatchObject({ level: 3, progress: 0, goal: 3 })
  })
})
