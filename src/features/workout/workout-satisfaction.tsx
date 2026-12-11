import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BackButton } from '../../components/ui/back-button'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'

export const websiteSatisfactionLabel = 'ประเมินความพึงพอใจ'

export const satisfactionQuestions = [
  ['design_score', 'ท่านพึงพอใจต่อรูปแบบและความสวยงามของเว็บไซต์มากน้อยเพียงใด'],
  ['usability_score', 'เว็บไซต์ใช้งานง่ายและสะดวกหรือไม่'],
  ['guidance_score', 'คำแนะนำและวิดีโอสาธิตท่าออกกำลังกายเข้าใจง่ายหรือไม่'],
  ['motivation_score', 'ระบบภารกิจและการสะสมคะแนนช่วยกระตุ้นให้อยากออกกำลังกายหรือไม่'],
  ['overall_score', 'โดยภาพรวมท่านพึงพอใจต่อเว็บไซต์ Momo Fitt มากน้อยเพียงใด'],
] as const

const questions = satisfactionQuestions

const ratings = [
  [5, 'พึงพอใจมากที่สุด'], [4, 'พึงพอใจมาก'], [3, 'พึงพอใจปานกลาง'],
  [2, 'พึงพอใจน้อย'], [1, 'พึงพอใจน้อยที่สุด'],
] as const

type Status = 'loading' | 'ready' | 'completed' | 'error'

export function WebsiteSatisfaction() {
  const [status, setStatus] = useState<Status>('loading')
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState<Partial<Record<typeof questions[number][0], number>>>({})
  const answered = Object.keys(answers).length
  const questionCount = questions.length

  useEffect(() => {
    if (!supabase) { setStatus('error'); return }
    const request = new AbortController()
    void supabase.from('workout_satisfaction_surveys').select('completed_at')
      .abortSignal(request.signal).maybeSingle().then(({ data, error }) => {
        if (!request.signal.aborted) setStatus(error ? 'error' : data ? 'completed' : 'ready')
      })
    return () => request.abort()
  }, [attempt])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || pending.current || answered !== questionCount) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const { error } = await supabase.from('workout_satisfaction_surveys').insert(answers)
      if (error && error.code !== '23505') throw error
      setStatus('completed')
    } catch {
      setError('ส่งแบบประเมินไม่สำเร็จ คำตอบยังอยู่ครบ กรุณาลองอีกครั้ง')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <div className="website-satisfaction">
    <div className="page-heading back-heading">
      <BackButton label="กลับไปโปรไฟล์" to="/profile" />
      <h1>{websiteSatisfactionLabel}</h1>
    </div>
    <section className="panel website-satisfaction-panel">
      {status === 'loading' && <p role="status">กำลังโหลดแบบประเมิน</p>}
      {status === 'completed' && <p role="status">ส่งแบบประเมินแล้ว ขอบคุณที่ช่วยประเมินเว็บไซต์ Momo Fitt</p>}
      {status === 'error' && <div>
        <p role="alert">โหลดแบบประเมินไม่สำเร็จ</p>
        <Button variant="outline" onClick={() => { setStatus('loading'); setAttempt((value) => value + 1) }}>ลองอีกครั้ง</Button>
      </div>}
      {status === 'ready' && <form className="workout-survey-form" onSubmit={submit}>
        <p>โปรดเลือกระดับความพึงพอใจที่ตรงกับความคิดเห็นของท่านมากที่สุด</p>
        <p className="workout-survey-progress" role="status">ตอบแล้ว {answered}/{questionCount} ข้อ</p>
        <fieldset className="workout-survey-questions" disabled={saving} aria-label="คำถามประเมินความพึงพอใจ">
          {questions.map(([key, question], index) => <fieldset className="workout-survey-question" key={key}>
            <legend>{index + 1}. {question}</legend>
            <div className="workout-survey-options">
              {ratings.map(([score, label]) => <label key={score}>
                <input type="radio" name={key} value={score} checked={answers[key] === score} required
                  aria-label={`${score} ${label}`} onChange={() => setAnswers((current) => ({ ...current, [key]: score }))} />
                <span>{score}</span>
              </label>)}
            </div>
          </fieldset>)}
        </fieldset>
        <ul className="workout-survey-scale" aria-label="ระดับคะแนน">
          {ratings.map(([score, label]) => <li key={score}><strong>{score}</strong> {label}</li>)}
        </ul>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <div className="confirm-dialog-actions">
          <Button type="submit" disabled={saving || answered !== questionCount} aria-busy={saving}>
            {saving ? 'กำลังส่งแบบประเมิน' : 'ส่งแบบประเมิน'}
          </Button>
        </div>
      </form>}
    </section>
  </div>
}
