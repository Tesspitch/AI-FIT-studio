import writeXlsxFile, { type SheetData } from 'write-excel-file/browser'
import { supabase } from '../../lib/supabase'
import { genderLabels } from '../account/personal-profile'
import { activityQuestions, dailyImpacts, habits, painAreas, painDurations, reportOccupations } from '../onboarding/screening'
import { satisfactionQuestions } from '../workout/workout-satisfaction'
import { userPageSize, workoutPageSize, type AdminUser, type Report } from './admin-report-data'

const participantHeaders = ['รหัสผู้ใช้', 'ชื่อที่แสดง', 'อายุ (ปี)', 'เพศ', 'อาชีพ']
const participantWidths = [39, 28, 12, 14, 28]

function labelFor(options: readonly (readonly [string, string])[], value: string | null) {
  return options.find(([key]) => key === value)?.[1] ?? value
}

function listLabels(options: readonly (readonly [string, string])[], values: string[]) {
  return values.map((value) => labelFor(options, value)).join(', ')
}

function sheet(name: string, headers: string[], widths: number[]) {
  const data: SheetData = [headers.map((value) => ({ value, fontWeight: 'bold', color: '#FFFFFF',
    backgroundColor: '#593590', wrap: true, height: 34 }))]
  return { sheet: name, data, columns: headers.map((_, i) => ({ width: widths[i] ?? 25 })),
    stickyRowsCount: 1, dateFormat: 'yyyy-mm-dd hh:mm:ss' }
}

async function fetchAllUsers(signal: AbortSignal) {
  const client = supabase
  if (!client) throw new Error('Supabase unavailable')
  const users = new Map<string, AdminUser>()
  for (let offset = 0; ; offset += userPageSize) {
    const { data, error } = await client.rpc('momo_admin_users', { p_search: '', p_offset: offset }).abortSignal(signal)
    if (error || !Array.isArray(data)) throw error ?? new Error('Invalid user list')
    for (const user of (data as AdminUser[]).slice(0, userPageSize)) users.set(user.id, user)
    if (data.length <= userPageSize) return [...users.values()]
  }
}

async function fetchUserReport(id: string, signal: AbortSignal) {
  const client = supabase
  if (!client) throw new Error('Supabase unavailable')
  const workouts = new Map<string, Report['workouts'][number]>()
  let report: Report | undefined
  for (let offset = 0; ; offset += workoutPageSize) {
    const { data, error } = await client.rpc('momo_admin_user_report', { p_user_id: id, p_offset: offset }).abortSignal(signal)
    if (error || !Array.isArray(data?.workouts)) throw error ?? new Error('Invalid user report')
    const page = data as Report
    report ??= page
    for (const workout of page.workouts.slice(0, workoutPageSize)) workouts.set(workout.id, workout)
    if (page.workouts.length <= workoutPageSize) return { ...report, workouts: [...workouts.values()] }
  }
}

function date(value: string) {
  return new Date(value)
}

export async function downloadAdminReport(signal: AbortSignal) {
  const users = await fetchAllUsers(signal)
  const activity = Object.entries(activityQuestions) as [keyof typeof activityQuestions, typeof activityQuestions[keyof typeof activityQuestions]][]
  const profiles = sheet('ข้อมูลผู้ใช้', [
    'รหัสผู้ใช้', 'ชื่อที่แสดง', 'ชื่อผู้ใช้', 'อีเมล', 'สมัครเมื่อ (UTC)', 'เพศ', 'อายุ (ปี)', 'ส่วนสูง (ซม.)', 'น้ำหนัก (กก.)',
    'ตอบคัดกรองแล้ว', 'ฝึกแล้ว', 'ตอบแบบประเมินแล้ว',
  ], [39, 28, 24, 35])
  const screenings = sheet('คำตอบคัดกรอง', [
    ...participantHeaders, 'ส่งเมื่อ (UTC)', 'กลุ่มอาชีพ', 'พฤติกรรมประจำ', 'บริเวณที่ปวด', 'ระยะเวลาที่ปวด',
    'คะแนนความปวด (0–10)', 'ผลกระทบต่อชีวิตประจำวัน', ...activity.map(([, item]) => item.label),
  ], [...participantWidths, 24, 25, 42, 42])
  const workouts = sheet('ผลกายบริหาร', [
    ...participantHeaders, 'รหัสการฝึก', 'เริ่มฝึกเมื่อ (UTC)', 'เวลาฝึก (วินาที)', 'คะแนนรวม (%)',
  ], [...participantWidths, 39, 24])
  const exercises = sheet('คะแนนรายท่า', [...participantHeaders, 'รหัสการฝึก', 'ท่า', 'คะแนน (%)'], [...participantWidths, 39, 33])
  const surveys = sheet('ความพึงพอใจเว็บไซต์', [
    ...participantHeaders, 'ส่งเมื่อ (UTC)', ...satisfactionQuestions.map(([, question]) => question),
  ], [...participantWidths, 24, 45, 40, 45, 46, 46])
  const pain = sheet('ความปวดหลังฝึก', [
    ...participantHeaders, 'ส่งเมื่อ (UTC)', 'คะแนนความปวดหลังฝึก (0–10)', 'รหัสการฝึก', 'เซ็ตที่',
  ], [...participantWidths, 24, 32, 39, 12])
  for (let start = 0; start < users.length; start += 4) {
    signal.throwIfAborted()
    const batch = users.slice(start, start + 4)
    const reports = await Promise.all(batch.map((user) => fetchUserReport(user.id, signal)))
    for (const [i, user] of batch.entries()) {
      const { profile, screening, survey, post_workout_pain: painAnswer, set_pain_assessments: setPain = [], workouts: sessions } = reports[i]
      const gender = profile.gender ? genderLabels[profile.gender] : null
      const participant = [user.id, profile.display_name || user.username, profile.age, gender, screening?.occupation ?? null]
      profiles.data.push([
        user.id, profile.display_name, user.username, user.email, date(user.created_at),
        gender, profile.age, profile.height_cm, profile.weight_kg,
        user.screened, user.trained, user.surveyed,
      ])
      if (screening) screenings.data.push([
        ...participant, date(screening.completed_at), labelFor(reportOccupations, screening.occupation_category),
        listLabels(habits, screening.habits), listLabels(painAreas, screening.pain_areas),
        labelFor(painDurations, screening.pain_duration), screening.pain_score, labelFor(dailyImpacts, screening.daily_impact),
        ...activity.map(([field, item]) => labelFor(item.options, screening[field])),
      ])
      if (survey) surveys.data.push([
        ...participant, date(survey.completed_at), ...satisfactionQuestions.map(([key]) => survey[key]),
      ])
      if (painAnswer) pain.data.push([...participant, date(painAnswer.completed_at), painAnswer.score])
      for (const answer of setPain) {
        pain.data.push([...participant, date(answer.completed_at), answer.score, answer.session_id, answer.set_number])
      }
      for (const session of sessions) {
        workouts.data.push([...participant, session.id, date(session.started_at), session.duration_seconds, session.score])
        for (const exercise of session.exercises) exercises.data.push([...participant, session.id, exercise.name, exercise.score])
      }
    }
  }

  const blob = await writeXlsxFile([profiles, screenings, workouts, exercises, surveys, pain]).toBlob()
  signal.throwIfAborted()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date())
  link.href = url
  link.download = `momo-fitt-reports-${today}.xlsx`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
