import { describe, expect, it } from 'vitest'
import { buildScreeningAnswers, getPainRating, isMissingScreeningTable } from './screening'

const activityAnswers = {
  exercise_frequency: 'one_to_two_days',
  exercise_duration: 'fifteen_to_thirty_minutes',
  sitting_duration: 'one_to_two_hours',
  movement_frequency: 'every_hour',
}

function responses(fields: Record<string, string | string[]>) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) form.append(name, item)
  }
  return form
}

describe('first-login screening', () => {
  it('normalizes a response with several habits and pain areas', () => {
    expect(buildScreeningAnswers(responses({
      occupation_category: 'employee', habits: ['long_sitting', 'neck_bending', 'long_sitting'], ...activityAnswers,
      pain_areas: ['neck', 'lower_back'], pain_duration: 'one_to_three_months', pain_score: '7', daily_impact: 'moderate',
    }))).toEqual({
      occupation: 'พนักงานประจำ', occupation_category: 'employee', habits: ['long_sitting', 'neck_bending'], ...activityAnswers,
      pain_areas: ['neck', 'lower_back'], pain_duration: 'one_to_three_months', pain_score: 7, daily_impact: 'moderate',
    })
  })

  it('records explicit no-pain answers without a duration or phantom impact', () => {
    expect(buildScreeningAnswers(responses({ occupation_category: 'student', no_pain: 'yes', pain_score: '8', ...activityAnswers }))).toEqual({
      occupation: 'นักเรียน/นักศึกษา', occupation_category: 'student', habits: [], pain_areas: [], pain_duration: null,
      pain_score: 0, daily_impact: 'none', ...activityAnswers,
    })
  })

  it('records government employment as a distinct occupation', () => {
    expect(buildScreeningAnswers(responses({ occupation_category: 'government_worker', no_pain: 'yes', ...activityAnswers })))
      .toMatchObject({ occupation: 'พนักงานรัฐ', occupation_category: 'government_worker' })
  })

  it('requires an explicit pain response and a valid duration, score, and impact when there is pain', () => {
    expect(buildScreeningAnswers(responses({ occupation_category: 'student', ...activityAnswers }))).toBeNull()
    const fields = { occupation_category: 'student', ...activityAnswers, pain_areas: ['neck'], pain_duration: 'under_one_week', pain_score: '4', daily_impact: 'low' }
    expect(buildScreeningAnswers(responses({ ...fields, pain_score: '11' }))).toBeNull()
    expect(buildScreeningAnswers(responses({ ...fields, pain_score: ' ' }))).toBeNull()
    expect(buildScreeningAnswers(responses({ ...fields, pain_areas: ['other'] }))).toBeNull()
    expect(buildScreeningAnswers(responses({ ...fields, pain_duration: '' }))).toBeNull()
  })

  it('requires the custom occupation only when Other is selected and validates the new choices', () => {
    const fields = { occupation_category: 'other', no_pain: 'yes', ...activityAnswers }
    expect(buildScreeningAnswers(responses(fields))).toBeNull()
    expect(buildScreeningAnswers(responses({ ...fields, occupation_other: ' ช่างภาพ ' }))).toMatchObject({
      occupation: 'ช่างภาพ', occupation_category: 'other',
    })
    expect(buildScreeningAnswers(responses({ ...fields, occupation_other: 'ช่างภาพ', movement_frequency: '' }))).toBeNull()
  })

  it('uses the stated score ranges at their boundaries', () => {
    expect([0, 1, 3, 4, 6, 7, 10].map((score) => getPainRating(score).meaning))
      .toEqual(['ไม่ปวดเลย', 'ปวดเล็กน้อย', 'ปวดเล็กน้อย', 'ปวดปานกลาง', 'ปวดปานกลาง', 'ปวดมาก', 'ปวดมาก'])
  })

  it('distinguishes a migration that is not installed from a failed check', () => {
    for (const code of ['PGRST205', '42P01']) expect(isMissingScreeningTable(code)).toBe(true)
    for (const code of ['42501', 'PGRST301', undefined]) expect(isMissingScreeningTable(code)).toBe(false)
  })
})
