import { describe, expect, it } from 'vitest'
import { emptyProfile, isProfileComplete, readProfileForm } from './personal-profile'

describe('personal profile onboarding', () => {
  it('requires all personal fields and a supported gender, even for legacy profiles', () => {
    const legacy = { ...emptyProfile, display_name: 'มิน', age: 22, height_cm: 165.5, weight_kg: 58 }
    expect(isProfileComplete(legacy)).toBe(false)
    expect(isProfileComplete({ ...legacy, gender: 'other' })).toBe(true)
    expect(isProfileComplete({ ...legacy, gender: 'male', display_name: '  ' })).toBe(false)
  })

  it('reads age, measurements and gender without overwriting legacy exercise experience', () => {
    const data = new FormData()
    for (const [key, value] of Object.entries({
      display_name: '  มิน  ', age: '22', height_cm: '165.5', weight_kg: '58', gender: 'female', experience_level: 'regular',
    })) data.set(key, value)

    expect(readProfileForm(data)).toEqual({ display_name: 'มิน', age: 22, height_cm: 165.5, weight_kg: 58, gender: 'female' })
  })
})
