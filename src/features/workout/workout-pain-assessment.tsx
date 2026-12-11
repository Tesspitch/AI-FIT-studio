import { Check, ClipboardList } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { supabase } from '../../lib/supabase'
import { getPainRating, painRatings } from '../onboarding/screening'

export const postWorkoutPainQuestion = 'ระดับความปวดหรือความไม่สบายกายของท่านในปัจจุบันอยู่ที่เท่าใด?'

type Status = 'idle' | 'checking' | 'not_due' | 'required' | 'completed' | 'submitted' | 'error'

export function useWorkoutPainAssessment() {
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
        const { data, error } = await client.rpc('workout_pain_status').abortSignal(request.signal)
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
      ? <PainDialog submitted={status === 'submitted'} onSubmitted={() => setStatus('submitted')}
          onContinue={() => setStatus('completed')} />
      : status === 'error' ? <ConfirmDialog role="dialog" title="ตรวจสอบสถานะแบบประเมินไม่สำเร็จ"
          description="บันทึกผลการฝึกแล้ว คุณลองตรวจสอบแบบประเมินอีกครั้งหรือกลับไปดูผลการฝึกได้"
          cancelLabel="ดูผลการฝึกต่อ" onCancel={() => setStatus('idle')}
          confirmLabel="ลองอีกครั้ง" pendingLabel="กำลังตรวจสอบ" pending={false} onConfirm={checkAfterRoutine} /> : null,
  }
}

function PainDialog({ submitted, onSubmitted, onContinue }: {
  submitted: boolean
  onSubmitted: () => void
  onContinue: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [painScore, setPainScore] = useState(0)
  const painRating = getPainRating(painScore)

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
    if (!supabase || pending.current) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const { error } = await supabase.from('workout_pain_assessments').insert({ score: painScore })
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
          {submitted ? 'ส่งแบบประเมินแล้ว' : 'ประเมินความปวดหลังทำกายบริหาร'}
        </h2>
        {submitted && <p>บันทึกคะแนนความปวดหลังฝึกแล้ว</p>}
      </div>
    </div>
    {submitted ? <div className="confirm-dialog-actions"><Button onClick={onContinue}>ใช้งานต่อ</Button></div>
      : <form className="workout-survey-form" onSubmit={submit}>
        <fieldset className="workout-survey-question workout-survey-pain" disabled={saving}
          aria-describedby="post-workout-pain-instructions post-workout-pain-scale">
          <legend><label htmlFor="post-workout-pain-score">{postWorkoutPainQuestion}</label></legend>
          <p id="post-workout-pain-instructions"><strong>คำชี้แจง</strong> กรุณาประเมินระดับความปวดหรือความไม่สบายกายบริเวณกล้ามเนื้อและร่างกายของท่าน
            หลังจากใช้งานเว็บไซต์ MOMO FITT โดยเลือกคะแนนตั้งแต่ 0–10 คะแนน ตามความรู้สึกของท่านในปัจจุบัน</p>
          <div id="post-workout-pain-scale">
            <p><strong>เกณฑ์การประเมินระดับความปวด (Numeric Rating Scale: NRS)</strong></p>
            <ul className="workout-survey-pain-scale">
              {painRatings.map(({ range, meaning, detail }) => <li key={range}><strong>{range} คะแนน · {meaning}</strong> {detail}</li>)}
            </ul>
          </div>
          <p id="post-workout-pain-selection">เลื่อนแถบให้ตรงกับระดับความปวดของท่านก่อนส่งแบบประเมิน</p>
          <div className="screening-scale post-workout-pain-range">
            <span aria-hidden="true">0</span>
            <input id="post-workout-pain-score" name="post_workout_pain_score" type="range" min={0} max={10} step={1}
              value={painScore} aria-describedby="post-workout-pain-selection"
              aria-valuetext={`${painScore} คะแนน · ${painRating.meaning}`}
              style={{ '--pain-fill': `${painScore * 10}%` } as CSSProperties}
              onChange={(event) => setPainScore(event.currentTarget.valueAsNumber)} />
            <span aria-hidden="true">10</span>
          </div>
          <output className="post-workout-pain-result" htmlFor="post-workout-pain-score">
            {painScore} / 10 · {painRating.meaning}
          </output>
        </fieldset>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <div className="confirm-dialog-actions">
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {saving ? 'กำลังส่งแบบประเมิน' : 'ส่งแบบประเมิน'}
          </Button>
        </div>
      </form>}
  </dialog>
}
