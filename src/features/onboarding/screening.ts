export const habits = [
  ['long_sitting', 'นั่งนาน'],
  ['long_standing', 'ยืนนาน'],
  ['neck_bending', 'ก้มคอหรือก้มหน้า'],
  ['repetitive_arm_use', 'ใช้มือหรือแขนซ้ำ ๆ'],
  ['frequent_reaching', 'ยกแขนหรือเอื้อมมือบ่อย'],
] as const

export const painAreas = [
  ['neck', 'คอ'],
  ['shoulders', 'บ่าและไหล่'],
  ['arms_elbows', 'แขนและข้อศอก'],
  ['wrists_hands', 'ข้อมือและมือ'],
  ['upper_back', 'หลังส่วนบน'],
  ['lower_back', 'หลังส่วนล่าง'],
  ['hips', 'สะโพก'],
  ['thighs_knees', 'ต้นขาและเข่า'],
  ['calves_ankles', 'น่องและข้อเท้า'],
] as const

export const painDurations = [
  ['under_one_week', 'น้อยกว่า 1 สัปดาห์'],
  ['one_to_four_weeks', '1–4 สัปดาห์'],
  ['one_to_three_months', '1–3 เดือน'],
  ['over_three_months', 'มากกว่า 3 เดือน'],
] as const

export const dailyImpacts = [
  ['none', 'ไม่ส่งผล'],
  ['low', 'เล็กน้อย'],
  ['moderate', 'ปานกลาง'],
  ['high', 'มาก'],
] as const

export const occupations = [
  ['employee', 'พนักงานประจำ'],
  ['government_worker', 'พนักงานรัฐ'],
  ['student', 'นักเรียน/นักศึกษา'],
  ['service', 'งานบริการ'],
  ['driver', 'งานขับรถ'],
  ['field_worker', 'งานภาคสนาม/แรงงาน'],
  ['other', 'อื่น ๆ'],
] as const

export const reportOccupations = [...occupations, ['office_worker', 'พนักงานออฟฟิศ']] as const

export const activityQuestions = {
  exercise_frequency: {
    question: '7. ปัจจุบันคุณออกกำลังกายบ่อยแค่ไหน',
    label: 'ความถี่ในการออกกำลังกาย',
    options: [
      ['none', 'ไม่ออกกำลังกายเลย'], ['one_to_two_days', '1–2 วัน/สัปดาห์'],
      ['three_to_five_days', '3–5 วัน/สัปดาห์'], ['six_to_seven_days', '6–7 วัน/สัปดาห์'],
    ],
  },
  exercise_duration: {
    question: '8. โดยปกติคุณออกกำลังกายครั้งละกี่นาที',
    label: 'เวลาออกกำลังกายต่อครั้ง',
    options: [
      ['none', 'ไม่ออกกำลังกาย'], ['under_fifteen_minutes', 'น้อยกว่า 15 นาที'],
      ['fifteen_to_thirty_minutes', '15–30 นาที'], ['thirty_one_to_sixty_minutes', '31–60 นาที'],
      ['over_sixty_minutes', 'มากกว่า 60 นาที'],
    ],
  },
  sitting_duration: {
    question: '9. คุณนั่งติดต่อกันโดยไม่ลุกเปลี่ยนอิริยาบถนานแค่ไหน',
    label: 'เวลาที่นั่งติดต่อกัน',
    options: [
      ['under_thirty_minutes', 'น้อยกว่า 30 นาที'], ['thirty_minutes_to_one_hour', '30 นาที–1 ชั่วโมง'],
      ['one_to_two_hours', '1–2 ชั่วโมง'], ['over_two_hours', 'มากกว่า 2 ชั่วโมง'],
    ],
  },
  movement_frequency: {
    question: '10. ระหว่างวันคุณลุกเดินหรือขยับร่างกายบ่อยแค่ไหน',
    label: 'ความถี่ในการลุกเดินหรือขยับร่างกาย',
    options: [
      ['every_thirty_minutes', 'ทุก 30 นาที'], ['every_hour', 'ทุก 1 ชั่วโมง'],
      ['every_two_hours', 'ทุก 2 ชั่วโมง'], ['every_three_hours_or_more', 'ทุก 3 ชั่วโมงขึ้นไป'],
      ['rarely', 'แทบไม่ได้ลุกเลย'],
    ],
  },
} as const

export const painRatings = [
  { range: '0', max: 0, meaning: 'ไม่ปวดเลย', detail: 'ไม่มีอาการปวดหรือไม่สบายกาย' },
  { range: '1–3', max: 3, meaning: 'ปวดเล็กน้อย', detail: 'มีอาการปวดเล็กน้อย แต่ยังสามารถเรียน ทำงาน หรือทำกิจกรรมต่าง ๆ ได้ตามปกติ' },
  { range: '4–6', max: 6, meaning: 'ปวดปานกลาง', detail: 'มีอาการปวดชัดเจน เริ่มรบกวนการเรียน การทำงาน หรือกิจกรรมในชีวิตประจำวัน' },
  { range: '7–10', max: 10, meaning: 'ปวดมาก', detail: 'มีอาการปวดรุนแรง ส่งผลกระทบต่อการเคลื่อนไหวและการใช้ชีวิตประจำวัน ควรพบแพทย์เพื่อรับการตรวจประเมิน' },
] as const

export function getPainRating(score: number) {
  return painRatings.find(({ max }) => score <= max) ?? painRatings[3]
}

export const maxOccupationLength = 120
export type ScreeningAnswers = Record<keyof typeof activityQuestions, string | null> & {
  occupation: string
  occupation_category: string | null
  habits: string[]
  pain_areas: string[]
  pain_duration: string | null
  pain_score: number
  daily_impact: string
}

function selectedOptions(form: FormData, name: string, options: readonly (readonly [string, string])[]) {
  const values = [...new Set(form.getAll(name))]
  return values.every((value): value is string => options.some(([id]) => id === value)) ? values : null
}

export function buildScreeningAnswers(form: FormData): ScreeningAnswers | null {
  const occupationOption = occupations.find(([value]) => value === form.get('occupation_category'))
  const customOccupation = form.get('occupation_other')
  const occupation = occupationOption?.[0] === 'other'
    ? (typeof customOccupation === 'string' ? customOccupation.trim() : '') : occupationOption?.[1]
  const selectedHabits = selectedOptions(form, 'habits', habits)
  const exercise_frequency = readActivityChoice(form, 'exercise_frequency')
  const exercise_duration = readActivityChoice(form, 'exercise_duration')
  const sitting_duration = readActivityChoice(form, 'sitting_duration')
  const movement_frequency = readActivityChoice(form, 'movement_frequency')
  if (!occupationOption || !occupation || occupation.length > maxOccupationLength || !selectedHabits
    || !exercise_frequency || !exercise_duration || !sitting_duration || !movement_frequency) return null

  const answers = { occupation, occupation_category: occupationOption[0], habits: selectedHabits,
    exercise_frequency, exercise_duration, sitting_duration, movement_frequency }

  if (form.get('no_pain') === 'yes') {
    return { ...answers, pain_areas: [], pain_duration: null, pain_score: 0, daily_impact: 'none' }
  }

  const areas = selectedOptions(form, 'pain_areas', painAreas)
  const duration = form.get('pain_duration')
  const impact = form.get('daily_impact')
  const score = form.get('pain_score')
  if (!areas?.length || typeof duration !== 'string' || !painDurations.some(([id]) => id === duration)
    || typeof impact !== 'string' || !dailyImpacts.some(([id]) => id === impact)
    || typeof score !== 'string' || !/^(?:[0-9]|10)$/.test(score)) return null

  return { ...answers, pain_areas: areas, pain_duration: duration, pain_score: Number(score), daily_impact: impact }
}

function readActivityChoice(form: FormData, name: keyof typeof activityQuestions) {
  const value = form.get(name)
  return activityQuestions[name].options.find(([id]) => id === value)?.[0] ?? null
}

export function isMissingScreeningTable(code: string | undefined) {
  return code === 'PGRST205' || code === '42P01'
}
