import { ClipboardList } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { activityQuestions, dailyImpacts, getPainRating, habits, painAreas, painDurations, type ScreeningAnswers } from '../onboarding/screening'

type SavedScreeningAnswers = Omit<ScreeningAnswers, 'occupation_category'>
type ScreeningState = { status: 'loading' | 'empty' | 'error' } | { status: 'ready'; answers: SavedScreeningAnswers }

function AnswerList({ labels, empty }: { labels: string[]; empty: string }) {
  return labels.length ? <ul className="profile-screening-tags">
    {labels.map((label) => <li key={label}>{label}</li>)}
  </ul> : <span>{empty}</span>
}

export function ProfileScreening({ userId }: { userId: string }) {
  const [screening, setScreening] = useState<ScreeningState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        if (!supabase) throw new Error('Screening is unavailable')
        const { data, error } = await supabase.from('first_login_screenings')
          .select('occupation, habits, pain_areas, pain_duration, pain_score, daily_impact, exercise_frequency, exercise_duration, sitting_duration, movement_frequency')
          .eq('user_id', userId).abortSignal(request.signal).maybeSingle<SavedScreeningAnswers>()
        if (error) throw error
        if (!request.signal.aborted) setScreening(data ? { status: 'ready', answers: data } : { status: 'empty' })
      } catch {
        if (!request.signal.aborted) setScreening({ status: 'error' })
      }
    }
    void load()
    return () => request.abort()
  }, [attempt, userId])

  return <section className="panel status-panel profile-panel profile-screening" aria-labelledby="profile-screening-title">
    <div className="profile-screening-heading">
      <span className="tile" aria-hidden="true"><ClipboardList size={21} /></span>
      <h2 id="profile-screening-title">คำตอบแบบคัดกรอง</h2>
    </div>
    {screening.status === 'loading' && <p role="status">กำลังโหลดคำตอบแบบคัดกรอง</p>}
    {screening.status === 'empty' && <p>ยังไม่มีคำตอบแบบคัดกรองในบัญชีนี้</p>}
    {screening.status === 'error' && <div className="profile-screening-retry">
      <p role="alert">โหลดคำตอบแบบคัดกรองไม่สำเร็จ</p>
      <Button variant="outline" onClick={() => {
        setScreening({ status: 'loading' })
        setAttempt((count) => count + 1)
      }}>ลองอีกครั้ง</Button>
    </div>}
    {screening.status === 'ready' && <ScreeningDetails answers={screening.answers} />}
  </section>
}

export function ScreeningDetails({ answers }: { answers: SavedScreeningAnswers }) {
  const habitLabels = habits.filter(([value]) => answers.habits.includes(value)).map(([, label]) => label)
  const areaLabels = painAreas.filter(([value]) => answers.pain_areas.includes(value)).map(([, label]) => label)
  const duration = painDurations.find(([value]) => value === answers.pain_duration)?.[1]
  const impact = dailyImpacts.find(([value]) => value === answers.daily_impact)?.[1]

  return <dl className="profile-values profile-screening-values">
    <div className="profile-value"><dt>อาชีพ</dt><dd>{answers.occupation}</dd></div>
    <div className="profile-value"><dt>พฤติกรรมที่ทำเป็นประจำ</dt><dd><AnswerList labels={habitLabels} empty="ไม่ได้เลือกพฤติกรรม" /></dd></div>
    <div className="profile-value"><dt>บริเวณที่ปวด</dt><dd><AnswerList labels={areaLabels} empty="ไม่มีอาการปวด" /></dd></div>
    <div className="profile-value"><dt>ระยะเวลาที่มีอาการปวด</dt><dd>{duration ?? 'ไม่มีอาการปวด'}</dd></div>
    <div className="profile-value"><dt>ระดับความปวด</dt><dd>{answers.pain_score} / 10 · {getPainRating(answers.pain_score).meaning}</dd></div>
    <div className="profile-value"><dt>ผลกระทบต่อชีวิตประจำวัน</dt><dd>{impact ?? 'ไม่ระบุ'}</dd></div>
    {Object.entries(activityQuestions).map(([field, { label, options }]) => {
      const value = options.find(([id]) => id === answers[field as keyof typeof activityQuestions])?.[1]
      return <div className="profile-value" key={field}>
        <dt>{label}</dt>
        <dd className={value ? undefined : 'muted'}>{value ?? 'ยังไม่ได้ตอบ'}</dd>
      </div>
    })}
  </dl>
}
