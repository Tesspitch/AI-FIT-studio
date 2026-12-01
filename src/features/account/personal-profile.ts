export const genderLabels = { male: 'ชาย', female: 'หญิง', other: 'อื่น ๆ' }
export type Gender = keyof typeof genderLabels

export type PersonalProfile = {
  display_name: string | null
  age: number | null
  height_cm: number | null
  weight_kg: number | null
  gender: Gender | null
}

export const emptyProfile: PersonalProfile = {
  display_name: null, age: null, height_cm: null, weight_kg: null, gender: null,
}

function isGender(value: unknown): value is Gender {
  return value === 'male' || value === 'female' || value === 'other'
}

export function isProfileComplete(profile: PersonalProfile) {
  return Boolean(profile.display_name?.trim() && isGender(profile.gender)
    && profile.age !== null && Number.isInteger(profile.age) && profile.age > 0
    && profile.height_cm !== null && Number.isFinite(profile.height_cm) && profile.height_cm > 0
    && profile.weight_kg !== null && Number.isFinite(profile.weight_kg) && profile.weight_kg > 0)
}

export function readProfileForm(data: FormData): PersonalProfile {
  const text = (key: string) => String(data.get(key) ?? '').trim() || null
  const number = (key: string) => {
    const value = text(key)
    return value === null ? null : Number(value)
  }
  const gender = data.get('gender')
  return {
    display_name: text('display_name'), age: number('age'), height_cm: number('height_cm'),
    weight_kg: number('weight_kg'), gender: isGender(gender) ? gender : null,
  }
}
