import { describe, expect, it } from 'vitest'
import { dailyExpLimit, expPerCare, getCheckInProgress, getPlantGrowth } from './garden-growth'

describe('garden EXP', () => {
  it('reaches the final level after seven maximum-EXP days', () => {
    expect(dailyExpLimit).toBe(3 * expPerCare)
    expect(Array.from({ length: 7 }, (_, day) => getPlantGrowth((day + 1) * dailyExpLimit).level))
      .toEqual([2, 3, 3, 4, 4, 4, 5])
  })

  it('shows progress toward the next threshold and caps plant growth at level five', () => {
    expect(getPlantGrowth(0)).toEqual({ level: 1, name: 'เมล็ดพันธุ์', progress: 0, goal: 15, remaining: 15 })
    expect(getPlantGrowth(5)).toMatchObject({ level: 1, progress: 5, goal: 15, remaining: 10 })
    expect(getPlantGrowth(30)).toMatchObject({ level: 3, progress: 0, goal: 30, remaining: 30 })
    expect(getPlantGrowth(105)).toMatchObject({ level: 5, progress: 1, goal: 1, remaining: 0 })
    expect(getPlantGrowth(150).level).toBe(5)
  })

  it('counts one bucket per claimed day and excludes missed check-ins from the remainder', () => {
    expect(getCheckInProgress(1, [])).toEqual({ days: 0, totalDays: 7, received: 0, remaining: 7 })
    expect(getCheckInProgress(7, [1, 3, 5, 7])).toEqual({ days: 4, totalDays: 7, received: 4, remaining: 0 })
    expect(getCheckInProgress(3, [2])).toEqual({ days: 1, totalDays: 7, received: 1, remaining: 5 })
  })
})
