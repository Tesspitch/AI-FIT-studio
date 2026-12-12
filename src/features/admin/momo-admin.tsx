import { Download } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { SignOutButton } from '../account/account'
import { genderLabels } from '../account/personal-profile'
import { ScreeningDetails } from '../account/profile-screening'
import { satisfactionQuestions } from '../workout/workout-satisfaction'
import { getPainRating } from '../onboarding/screening'
import { CommunityModeration } from '../community/community-moderation'
import { userPageSize, workoutPageSize, type AdminUser, type Report } from './admin-report-data'

const dateFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

type Result<T> = { status: 'loading' | 'denied' | 'error' } | { status: 'ready'; data: T | null }

function useReport<T>(search: string, offset: number, userId?: string) {
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([search, offset, userId, attempt])
  const [result, setResult] = useState<{ key: string; value: Result<T> }>()

  useEffect(() => {
    const controller = new AbortController()
    const client = supabase
    async function load() {
      try {
        if (!client) throw new Error('Supabase unavailable')
        const request = userId ? client.rpc('momo_admin_user_report', { p_user_id: userId, p_offset: offset })
          : client.rpc('momo_admin_users', { p_search: search, p_offset: offset })
        const { data, error } = await request.abortSignal(controller.signal)
        if (!controller.signal.aborted) setResult({ key, value: error
          ? { status: error.code === '42501' ? 'denied' : 'error' } : { status: 'ready', data: data as T | null } })
      } catch {
        if (!controller.signal.aborted) setResult({ key, value: { status: 'error' } })
      }
    }
    void load()
    return () => controller.abort()
  }, [key, offset, search, userId])

  return { result: result?.key === key ? result.value : { status: 'loading' } as const,
    retry: () => setAttempt((count) => count + 1) }
}

function ReportNotice({ status, retry }: { status: Exclude<Result<unknown>['status'], 'ready'>; retry: () => void }) {
  return <div className="panel admin-panel admin-notice">
    {status === 'loading' ? <p role="status">กำลังโหลดข้อมูล</p>
      : status === 'denied' ? <p role="alert">บัญชีนี้ไม่มีสิทธิ์ดูรายงานผู้ใช้</p>
        : <><p role="alert">โหลดข้อมูลรายงานไม่สำเร็จ</p><Button variant="outline" onClick={retry}>ลองอีกครั้ง</Button></>}
  </div>
}

function Pagination({ page, hasNext, onPage }: { page: number; hasNext: boolean; onPage: (page: number) => void }) {
  if (page === 0 && !hasNext) return null
  return <nav className="admin-pagination" aria-label="เปลี่ยนหน้ารายการ">
    <Button variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>ก่อนหน้า</Button>
    <span>หน้า {page + 1}</span>
    <Button variant="outline" disabled={!hasNext} onClick={() => onPage(page + 1)}>ถัดไป</Button>
  </nav>
}

function ReportExport() {
  const active = useRef<AbortController | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')

  useEffect(() => () => active.current?.abort(), [])

  async function download() {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setStatus('loading')
    try {
      const { downloadAdminReport } = await import('./export-admin-report')
      await downloadAdminReport(controller.signal)
      if (!controller.signal.aborted) setStatus('idle')
    } catch {
      if (!controller.signal.aborted) setStatus('error')
    } finally {
      controller.abort()
      active.current = null
    }
  }

  return <>
    <Button variant="outline" onClick={() => void download()} disabled={status === 'loading'} aria-busy={status === 'loading'}>
      <Download size={17} aria-hidden="true" />{status === 'loading' ? 'กำลังเตรียมไฟล์ Excel' : 'ส่งออกทั้งหมดเป็น Excel'}
    </Button>
    {status === 'error' && <p className="notice notice-error" role="alert">สร้างไฟล์ Excel ไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
  </>
}

export function MomoAdmin({ brand }: { brand: ReactNode }) {
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<AdminUser | null>(null)
  const { result, retry } = useReport<AdminUser[]>(search, page * userPageSize)
  const users = result.status === 'ready' ? result.data ?? [] : []

  return <div className="auth-page momo-admin">
    <header className="auth-header screening-header">
      {brand}
      <div className="admin-header-actions">
        {result.status === 'denied' && <Link to="/">กลับหน้าหลัก</Link>}
        <SignOutButton className="screening-sign-out" />
      </div>
    </header>
    <main className="admin-main">
      <div className="page-heading"><h1>รายงานผู้ใช้ Momo Fitt</h1>
        <p>ข้อมูลส่วนตัว คำตอบคัดกรอง ผลกายบริหาร และแบบประเมินหลังฝึก</p></div>
      {selected ? <AdminUserReport key={selected.id} user={selected} onBack={() => setSelected(null)} />
        : result.status !== 'ready' ? <ReportNotice status={result.status} retry={retry} />
          : <section className="panel admin-panel" aria-labelledby="admin-users-title">
            <div className="admin-users-header"><h2 id="admin-users-title">รายชื่อผู้ใช้</h2><ReportExport /></div>
            <form className="admin-search" onSubmit={(event) => {
              event.preventDefault()
              setSearch(draft.trim())
              setPage(0)
            }}>
              <label>ค้นหาผู้ใช้
                <input type="search" value={draft} onChange={(event) => setDraft(event.target.value)}
                  placeholder="ชื่อ ชื่อผู้ใช้ หรืออีเมล" maxLength={100} />
              </label>
              <Button type="submit">ค้นหา</Button>
            </form>
            {users.length ? <ul className="admin-users">
              {users.slice(0, userPageSize).map((user) => <li key={user.id}>
                <div><strong>{user.display_name || user.username || 'ผู้ใช้'}</strong><p>{user.email ?? user.username ?? '—'}</p></div>
                <div className="admin-statuses">
                  <span data-done={user.screened}>คัดกรอง{user.screened ? 'แล้ว' : 'ยังไม่ครบ'}</span>
                  <span data-done={user.trained}>{user.trained ? 'ฝึกแล้ว' : 'ยังไม่ฝึก'}</span>
                  <span data-done={user.surveyed}>{user.surveyed ? 'ประเมินแล้ว' : 'ยังไม่ประเมิน'}</span>
                </div>
                <Button variant="outline" onClick={() => setSelected(user)}>ดูรายงาน</Button>
              </li>)}
            </ul> : <p>ไม่พบผู้ใช้</p>}
            <Pagination page={page} hasNext={users.length > userPageSize} onPage={setPage} />
          </section>}
      {!selected && result.status === 'ready' && <CommunityModeration />}
    </main>
  </div>
}

function formatDuration(seconds: number | null) {
  if (seconds === null) return '—'
  const total = Math.floor(seconds)
  return `${Math.floor(total / 60)} นาที ${total % 60} วินาที`
}

function AdminUserReport({ user, onBack }: { user: AdminUser; onBack: () => void }) {
  const [page, setPage] = useState(0)
  const { result, retry } = useReport<Report>('', page * workoutPageSize, user.id)
  const report = result.status === 'ready' ? result.data : null
  const profile = report?.profile
  return <div className="admin-report">
    <div className="admin-report-heading"><Button variant="outline" onClick={onBack}>กลับรายชื่อ</Button>
      <h2>{user.display_name || user.username || user.email || 'รายงานผู้ใช้'}</h2></div>
    {result.status !== 'ready' ? <ReportNotice status={result.status} retry={retry} /> : !report || !profile
      ? <p>ไม่พบรายงานสำหรับบัญชีนี้</p> : <>
        <div className="admin-report-grid">
          <section className="panel admin-panel"><h3>ข้อมูลผู้ใช้</h3>
            <dl className="profile-values">
              {[
                ['ชื่อที่แสดง', profile.display_name], ['ชื่อผู้ใช้', user.username], ['อีเมล', user.email],
                ['สมัครเมื่อ', dateFormat.format(new Date(user.created_at))],
                ['เพศ', profile.gender ? genderLabels[profile.gender] : null], ['อายุ', profile.age && `${profile.age} ปี`],
                ['ส่วนสูง', profile.height_cm && `${profile.height_cm} ซม.`], ['น้ำหนัก', profile.weight_kg && `${profile.weight_kg} กก.`],
              ].map(([label, value]) => <div key={label} className="profile-value"><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}
            </dl>
          </section>
          <section className="panel admin-panel"><h3>คำตอบแบบคัดกรอง</h3>
            {report.screening ? <><p>ส่งเมื่อ {dateFormat.format(new Date(report.screening.completed_at))}</p>
              <ScreeningDetails answers={report.screening} /></> : <p>ยังไม่มีคำตอบ</p>}
          </section>
        </div>
        <section className="panel admin-panel"><h3>ประวัติกายบริหาร</h3>
          {report.workouts.length ? <ul className="admin-workouts">
            {report.workouts.slice(0, workoutPageSize).map((workout) => <li key={workout.id}>
              <details><summary>{dateFormat.format(new Date(workout.started_at))} · {formatDuration(workout.duration_seconds)} · {workout.score === null ? 'ประเมินไม่ได้' : `${workout.score}%`}</summary>
                {workout.exercises.length ? <ul>{workout.exercises.map((exercise, index) => <li key={index}>
                  {exercise.name} · {exercise.score === null ? 'ประเมินไม่ได้' : `${Math.round(exercise.score * 10) / 10}%`}
                </li>)}</ul> : <p>ไม่มีคะแนนรายท่า</p>}
              </details>
            </li>)}
          </ul> : <p>ยังไม่มีการฝึกที่บันทึก</p>}
          <Pagination page={page} hasNext={report.workouts.length > workoutPageSize} onPage={setPage} />
        </section>
        <section className="panel admin-panel"><h3>ความพึงพอใจเว็บไซต์</h3>
          {report.survey ? <><p>ส่งเมื่อ {dateFormat.format(new Date(report.survey.completed_at))}</p>
            <dl className="admin-survey">{satisfactionQuestions.map(([key, question]) => <div key={key}>
              <dt>{question}</dt><dd>{report.survey?.[key]} / 5</dd>
            </div>)}</dl></> : <p>ยังไม่มีคำตอบ</p>}
        </section>
        <section className="panel admin-panel"><h3>ความปวดหลังทำกายบริหาร</h3>
          {(report.set_pain_assessments?.length || report.post_workout_pain) ? <dl className="admin-survey">
            {report.set_pain_assessments?.map((answer) => <div key={`${answer.session_id}:${answer.set_number}`}>
              <dt>เซ็ตที่ {answer.set_number} · {dateFormat.format(new Date(answer.completed_at))}</dt>
              <dd>{answer.score} / 10 · {getPainRating(answer.score).meaning}</dd>
            </div>)}
            {report.post_workout_pain && <div>
              <dt>คำตอบเดิม · {dateFormat.format(new Date(report.post_workout_pain.completed_at))}</dt>
              <dd>{report.post_workout_pain.score} / 10 · {getPainRating(report.post_workout_pain.score).meaning}</dd>
            </div>}
          </dl> : <p>ยังไม่มีข้อมูล</p>}
        </section>
      </>}
  </div>
}
