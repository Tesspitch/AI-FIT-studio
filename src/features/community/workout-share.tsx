import { Activity } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { formatRoutineTime } from '../pose/maneevej-session'
import { communityRpc, type SharedWorkout } from './community-api'

export function WorkoutShareLink({ sessionId }: { sessionId: string }) {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  params.set('share', sessionId)
  return <Button asChild variant="outline"><Link to={{ search: params.toString() }}>
    <Activity size={17} aria-hidden="true" />แชร์ผลฝึก
  </Link></Button>
}

export function WorkoutCard({ workout }: { workout: SharedWorkout }) {
  return <section className="community-workout">
    <strong><Activity size={17} aria-hidden="true" />{workout.name}</strong>
    <dl>
      <div><dt>คะแนนเฉลี่ย</dt><dd>{workout.score === null ? 'ประเมินไม่ได้' : workout.score + workout.unit}</dd></div>
      <div><dt>เวลาฝึก</dt><dd>{workout.duration_ms === null ? '—' : formatRoutineTime(workout.duration_ms)}</dd></div>
    </dl>
  </section>
}

export function CommunityComposer({ sessionId, initialBody = '', existingWorkout = null, editing = false, onSave, onClose }: {
  sessionId?: string
  initialBody?: string
  existingWorkout?: SharedWorkout | null
  editing?: boolean
  onSave: (body: string) => Promise<void> | void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [body, setBody] = useState(initialBody)
  const [workout, setWorkout] = useState<SharedWorkout | null>(existingWorkout)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  useLayoutEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (!sessionId) return
    const request = new AbortController()
    void communityRpc<SharedWorkout>('community_workout', { p_session: sessionId }, request.signal)
      .then((result) => { if (!request.signal.aborted) setWorkout(result) })
      .catch(() => { if (!request.signal.aborted) setPreviewFailed(true) })
    return () => request.abort()
  }, [sessionId, previewAttempt])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = body.trim()
    if (locked.current || (sessionId && !workout) || (!workout && !text)) return
    locked.current = true
    setPending(true)
    setSaveFailed(false)
    try {
      await onSave(text)
    } catch {
      setSaveFailed(true)
    } finally {
      locked.current = false
      setPending(false)
    }
  }

  return <dialog ref={dialog} className="confirm-dialog community-composer" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); if (!locked.current) onClose() }}>
    <h2 id={titleId}>{editing ? 'แก้ไขโพสต์' : sessionId ? 'แชร์ผลการฝึก' : 'สร้างโพสต์'}</h2>
    <p>สมาชิก Momo Fitt ที่เข้าสู่ระบบจะเห็นโพสต์นี้</p>
    {workout && <WorkoutCard workout={workout} />}
    {sessionId && !workout && (previewFailed
      ? <div><p role="alert">โหลดผลฝึกไม่สำเร็จ</p><Button variant="outline" onClick={() => {
        setPreviewFailed(false)
        setPreviewAttempt((value) => value + 1)
      }}>ลองอีกครั้ง</Button></div>
      : <p role="status">กำลังโหลดผลฝึก</p>)}
    <form onSubmit={(event) => void submit(event)}>
      <label className="sr-only" htmlFor={titleId + '-body'}>ข้อความโพสต์</label>
      <textarea id={titleId + '-body'} rows={3} maxLength={500} value={body} disabled={pending}
        placeholder={sessionId || workout ? 'เพิ่มแคปชัน (ไม่บังคับ)' : 'เขียนข้อความของคุณ'}
        onChange={(event) => setBody(event.target.value)} />
      {saveFailed && <p className="notice notice-error" role="alert">บันทึกโพสต์ไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
      <div className="confirm-dialog-actions">
        <Button variant="ghost" disabled={pending} onClick={onClose}>ยกเลิก</Button>
        <Button type="submit" disabled={pending || (sessionId && !workout) || (!workout && !body.trim())}>
          {pending ? 'กำลังบันทึก' : editing ? 'บันทึก' : 'โพสต์'}
        </Button>
      </div>
    </form>
  </dialog>
}

export function ShareWorkoutComposer({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const navigate = useNavigate()
  const [requestId] = useState(() => crypto.randomUUID())
  return <CommunityComposer sessionId={sessionId} onClose={onClose} onSave={async (body) => {
    await communityRpc<string>('community_publish', { p_body: body, p_session: sessionId, p_request: requestId })
    navigate('/community', { replace: true })
  }} />
}
