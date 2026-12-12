import { Check, ClipboardList } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { getPainRating, painRatings } from '../onboarding/screening'
import type { RoutineRun } from '../pose/maneevej-draft'
import type { RecordedRound } from '../pose/maneevej-session'

export const postWorkoutPainQuestion = 'ระดับความปวดหรือความไม่สบายกายของท่านในปัจจุบันอยู่ที่เท่าใด?'

export function WorkoutPainAssessment({ run, setNumber, rounds, isLast, onContinue }: {
  run: RoutineRun
  setNumber: number
  rounds: RecordedRound[]
  isLast: boolean
  onContinue: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const pending = useRef(false)
  const [submitted, setSubmitted] = useState(false)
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
    if (pending.current || submitted) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      if (!supabase) throw new Error('Supabase is unavailable')
      const { error } = await supabase.rpc('save_maneevej_set_pain', {
        p_session_id: run.id,
        p_set_number: setNumber,
        p_score: painScore,
        p_started_at: new Date(run.startedAt).toISOString(),
        p_elapsed_ms: rounds.map(({ elapsedMs }) => Math.round(elapsedMs)),
      }).abortSignal(AbortSignal.timeout(12000))
      if (error) throw error
      setSubmitted(true)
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
        <p>{submitted ? `บันทึกคะแนนความปวดหลังฝึกเซ็ตที่ ${setNumber} แล้ว` : `ทำครบ 5 ท่าในเซ็ตที่ ${setNumber} แล้ว`}</p>
      </div>
    </div>
    {submitted ? <div className="confirm-dialog-actions"><Button onClick={onContinue}>
      {isLast ? 'ดูสรุปการฝึก' : 'ไปช่วงพัก'}
    </Button></div>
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
