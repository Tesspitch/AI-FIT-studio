import { Check, ClipboardList } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { supabase } from '../../lib/supabase'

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

type Status = 'idle' | 'checking' | 'not_due' | 'required' | 'completed' | 'submitted' | 'error'

export function useWorkoutSatisfaction() {
  const [status, setStatus] = useState<Status>('idle')
  const [attempt, setAttempt] = useState(0)
  const checkAfterRoutine = useCallback(() => {
    setStatus('checking')
    setAttempt((current) => current + 1)
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || attempt === 0) return
    const request = new AbortController()
    const timeout = window.setTimeout(() => {
      request.abort()
      setStatus('error')
    }, 8000)
    void (async () => {
      try {
        const { data, error } = await client.rpc('workout_satisfaction_status').abortSignal(request.signal)
        if (request.signal.aborted) return
        if (error || (data !== 'not_due' && data !== 'required' && data !== 'completed')) throw error ?? new Error('Invalid survey status')
        setStatus(data)
      } catch {
        if (!request.signal.aborted) setStatus('error')
      } finally {
        window.clearTimeout(timeout)
      }
    })()
    return () => {
      window.clearTimeout(timeout)
      request.abort()
    }
  }, [attempt])

  return {
    onRoutineSaved: checkAfterRoutine,
    checking: status === 'checking',
    blocking: status === 'required' || status === 'submitted' || status === 'error',
    dialog: status === 'required' || status === 'submitted'
      ? <SatisfactionDialog submitted={status === 'submitted'} onSubmitted={() => setStatus('submitted')}
          onContinue={() => setStatus('completed')} />
      : status === 'error' ? <ConfirmDialog role="dialog" title="ตรวจสอบสถานะแบบประเมินไม่สำเร็จ"
          description="กรุณาลองอีกครั้งเพื่อตรวจสอบว่าต้องตอบแบบประเมินหลังการฝึกหรือไม่"
          confirmLabel="ลองอีกครั้ง" pendingLabel="กำลังตรวจสอบ" pending={false} onConfirm={checkAfterRoutine} /> : null,
  }
}

function SatisfactionDialog({ submitted, onSubmitted, onContinue }: {
  submitted: boolean
  onSubmitted: () => void
  onContinue: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState<Partial<Record<typeof questions[number][0], number>>>({})
  const answered = Object.keys(answers).length

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const previousFocus = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [submitted])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || pending.current || answered !== questions.length) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const { error } = await supabase.from('workout_satisfaction_surveys').insert(answers)
      if (error && error.code !== '23505') throw error
      onSubmitted()
    } catch {
      setError('ส่งแบบประเมินไม่สำเร็จ คำตอบยังอยู่ครบ กรุณาลองอีกครั้ง')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <dialog ref={dialog} className="confirm-dialog workout-survey" aria-labelledby="workout-survey-title"
    onCancel={(event) => event.preventDefault()}>
    <div className="workout-survey-heading">
      <span className={`tile ${submitted ? 'tile-mint' : 'tile-lavender'}`}>
        {submitted ? <Check size={22} aria-hidden="true" /> : <ClipboardList size={22} aria-hidden="true" />}
      </span>
      <div>
        <h2 id="workout-survey-title" ref={heading} tabIndex={-1}>
          {submitted ? 'ส่งแบบประเมินแล้ว' : 'แบบประเมินความพึงพอใจต่อเว็บไซต์ Momo Fitt'}
        </h2>
        {submitted && <p>ขอบคุณที่ช่วยประเมินเว็บไซต์</p>}
      </div>
    </div>
    {submitted ? <div className="confirm-dialog-actions"><Button onClick={onContinue}>ใช้งานต่อ</Button></div>
      : <form className="workout-survey-form" onSubmit={submit}>
        <p>โปรดเลือกระดับความพึงพอใจที่ตรงกับความคิดเห็นของท่านมากที่สุด</p>
        <p className="workout-survey-progress" role="status">ตอบแล้ว {answered}/{questions.length} ข้อ</p>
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
          <Button type="submit" disabled={saving || answered !== questions.length} aria-busy={saving}>
            {saving ? 'กำลังส่งแบบประเมิน' : 'ส่งแบบประเมิน'}
          </Button>
        </div>
      </form>}
  </dialog>
}
