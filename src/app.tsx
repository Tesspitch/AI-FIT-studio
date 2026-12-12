import {
  CalendarDays, Camera, ChevronRight, CircleHelp, ClipboardList,
  Droplets, Dumbbell, Focus, House, Layers, PanelLeftClose, PanelLeftOpen, Play, ShieldCheck, Sprout, Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from './components/ui/button'
import { BackButton } from './components/ui/back-button'
import { useExercises } from './features/exercises/use-exercises'
import { Account, AccountAvatar, History, ProfileGate, SignIn, SignOutButton, useAccount, type ProfileState } from './features/account/account'
import { useOfficeReferral } from './features/account/office-referral'
import { QuickTips, useQuickTips } from './features/onboarding/quick-tips'
import { ScreeningGate } from './features/onboarding/screening-gate'
import { MomoAdmin } from './features/admin/momo-admin'
import { Community } from './features/community/community'
import { isCommunityPath, takeCommunityReturn } from './features/community/community-api'
import { ShareWorkoutComposer } from './features/community/workout-share'
import { Studio } from './features/pose/studio'
import { maneevejVariants } from './features/pose/maneevej-variants'
import { readRoutineDraft, routineDraftKey } from './features/pose/maneevej-draft'
import { maneevejExercises } from './features/pose/maneevej'
import { getRoutineStep, setsPerRoutine } from './features/pose/maneevej-session'
import { WorkoutOverview } from './features/workout/workout-overview'
import { DashboardMascot } from './features/workout/dashboard-mascot'
import { WebsiteSatisfaction, websiteSatisfactionLabel } from './features/workout/workout-satisfaction'
import { WebsiteSatisfactionReminder } from './features/workout/website-satisfaction-reminder'
import { OfficePainScoreGuide, OfficeSyndromeGuide } from './features/workout/office-syndrome-guide'
import { OfficePreventionDialog } from './features/workout/office-prevention-dialog'
import { OfficeGarden, OfficeGardenShortcut, useGardenCheckIn, type Garden } from './features/garden/office-garden'
import { referenceVideoUrl, supabase } from './lib/supabase'
import momoMascot from './assets/momo-mascot.png'
import momoIcon from './assets/momo-fitt-icon.png'

const pages = [
  { path: '/', label: 'หน้าหลัก', icon: House },
  { path: '/history', label: 'ประวัติ', icon: CalendarDays },
  { path: '/studio', label: 'ห้องฝึก', icon: Dumbbell },
  { path: '/garden', label: 'สวน', icon: Sprout },
  { path: '/community', label: 'ชุมชน', icon: Users },
]

const prepSteps = [
  { label: 'จัดพื้นที่ให้พร้อม', detail: 'เผื่อระยะให้ขยับตัวได้สะดวก', icon: Focus, color: 'lavender' },
  { label: 'ตั้งกล้องให้เห็นเต็มตัว', detail: 'วางกล้องให้มั่นคงในที่มีแสงพอ', icon: Camera, color: 'mint' },
  { label: 'เตรียมน้ำดื่มไว้ใกล้ตัว', detail: 'พักและดื่มน้ำได้ตามต้องการ', icon: Droplets, color: 'pink' },
]

const preventionSeenKey = 'momo-fitt.home-office-prevention-seen'

export function App() {
  const { pathname, search, hash } = useLocation()
  const { user, loading } = useAccount()
  const navigate = useNavigate()
  const isAdminPage = pathname.replace(/\/$/, '') === '/momo-admin'
  const { inviteToken, invitePending } = useOfficeReferral(loading || user || isAdminPage ? '' : search, null)
  useEffect(() => {
    if (loading || !user) return
    const destination = takeCommunityReturn()
    if (destination && pathname === '/') navigate(destination, { replace: true })
  }, [loading, navigate, pathname, user])
  if (loading || invitePending) return <SignInPage loading />
  if (isAdminPage && pathname !== '/momo-admin') return <Navigate to="/momo-admin" replace />
  if (!user) {
    if (pathname === '/' || isAdminPage || isCommunityPath(pathname)) {
      return <SignInPage loading={false} inviteToken={isAdminPage ? null : inviteToken} />
    }
    if (pathname.replace(/\/$/, '') === '/profile') {
      return <Navigate to={{ pathname: '/', search, hash }} replace />
    }
    return <Navigate to="/" replace />
  }
  if (isAdminPage) return <MomoAdmin key={user.id} brand={<Brand admin />} />
  return <MemberEntry key={user.id} pathname={pathname} user={user} />
}

function MemberEntry({ pathname, user }: {
  pathname: string
  user: NonNullable<ReturnType<typeof useAccount>['user']>
}) {
  const [role, setRole] = useState<'checking' | 'admin' | 'member' | 'error'>('checking')
  const [attempt, setAttempt] = useState(0)
  useOfficeReferral('', role === 'member' ? user : null)

  useEffect(() => {
    const client = supabase
    if (!client) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      controller.abort()
      setRole('error')
    }, 5000)
    void (async () => {
      try {
        const { data, error } = await client.rpc('momo_is_report_admin').abortSignal(controller.signal)
        if (!controller.signal.aborted) setRole(error || typeof data !== 'boolean' ? 'error' : data ? 'admin' : 'member')
      } catch {
        if (!controller.signal.aborted) setRole('error')
      } finally {
        window.clearTimeout(timeout)
      }
    })()
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt])

  if (role === 'checking') return <SignInPage loading />
  if (role === 'admin') return <Navigate to="/momo-admin" replace />
  if (role === 'error') return <div className="auth-page screening-page">
    <header className="auth-header screening-header"><Brand /><SignOutButton className="screening-sign-out" /></header>
    <main className="panel auth-card screening-card">
      <p className="notice notice-error" role="alert">ตรวจสอบสิทธิ์บัญชีไม่สำเร็จ กรุณาลองอีกครั้ง</p>
      <div className="screening-actions"><Button variant="outline" onClick={() => {
        setRole('checking')
        setAttempt((current) => current + 1)
      }}>ลองอีกครั้ง</Button></div>
    </main>
  </div>

  return <ScreeningGate userId={user.id} brand={<Brand />}>
    <ProfileGate user={user} brand={<Brand />}>
      {(profileState) => <Workspace pathname={pathname} user={user} profileState={profileState} />}
    </ProfileGate>
  </ScreeningGate>
}

function Brand({ admin = false }: { admin?: boolean }) {
  return <Link to={admin ? '/momo-admin' : '/'} className="brand" aria-label={admin ? 'Momo Fitt หน้าผู้ดูแล' : 'Momo Fitt หน้าแรก'}>
    <img className="brand-mark" src={momoIcon} alt="" width={39} height={39} />
    <span>Momo <span className="brand-accent">Fitt</span></span>
  </Link>
}

function SignInPage({ loading, inviteToken }: { loading: boolean; inviteToken?: string | null }) {
  const [mode, setMode] = useState<boolean | null>(null)
  const register = mode ?? Boolean(inviteToken)
  return <div className="auth-page" data-mode={register ? 'register' : 'sign-in'}>
    <header className="auth-header"><Brand /></header>
    <main className="auth-layout">
      <section className="auth-intro" aria-labelledby="auth-intro-title">
        <div className="auth-intro-copy">
          <h2 id="auth-intro-title">พักจากโต๊ะสักนิด</h2>
          <p>ยืดเหยียดระหว่างวันสำหรับคนทำงานหน้าคอม พร้อมดูท่าทางของตัวเองผ่านกล้อง</p>
        </div>
        <img src={momoMascot} alt="" fetchPriority="high" />
        <div className="auth-privacy"><ShieldCheck size={17} aria-hidden="true" />ภาพจากกล้องประมวลผลบนอุปกรณ์ของคุณ</div>
      </section>
      {loading ? <section className="auth-card panel" aria-busy="true">
        <h1>เข้าสู่ระบบ</h1><p className="auth-caption" role="status">กำลังตรวจสอบบัญชี</p>
      </section> : supabase ? <SignIn register={register} onModeChange={setMode} inviteToken={inviteToken} /> : <section className="auth-card panel">
        <h1>เข้าสู่ระบบ</h1><p className="auth-caption" role="status">ระบบบัญชียังไม่พร้อม กรุณาลองใหม่ภายหลัง</p>
      </section>}
    </main>
  </div>
}

function Workspace({ pathname, user, profileState }: {
  pathname: string
  user: NonNullable<ReturnType<typeof useAccount>['user']>
  profileState: ProfileState
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ai-fit.sidebar-collapsed') === 'true'
    } catch {
      return false
    }
  })
  const pageLabel = (pathname === '/profile' ? 'โปรไฟล์' : pathname === '/feedback' ? websiteSatisfactionLabel : pages.find(({ path }) => path === pathname
    || (path === '/community' && pathname.startsWith('/community/')))?.label) ?? 'รายละเอียดท่า'
  const catalog = useExercises()
  const tips = useQuickTips(user.id, pathname)
  const gardenCheckIn = useGardenCheckIn()
  const [preventionSeen, setPreventionSeen] = useState(() => {
    try {
      return localStorage.getItem(preventionSeenKey) === '1'
    } catch {
      return false
    }
  })
  const showPrevention = pathname === '/' && gardenCheckIn.checkedIn && !preventionSeen
  const [params, setParams] = useSearchParams()
  const shareId = ['/history', '/studio'].includes(pathname.replace(/\/$/, '')) ? params.get('share') : null
  const displayName = profileState.profile?.display_name?.trim()
  const toggleLabel = sidebarCollapsed ? 'ขยายแถบด้านข้าง' : 'ย่อแถบด้านข้าง'

  function dismissPrevention() {
    setPreventionSeen(true)
    try {
      localStorage.setItem(preventionSeenKey, '1')
    } catch {
      // Keep the poster dismissed for the current workspace.
    }
  }

  function toggleSidebar() {
    const collapsed = !sidebarCollapsed
    setSidebarCollapsed(collapsed)
    try {
      localStorage.setItem('ai-fit.sidebar-collapsed', String(collapsed))
    } catch {
      // The current view still responds if storage is unavailable.
    }
  }

  return <div className={sidebarCollapsed ? 'app-shell sidebar-collapsed' : 'app-shell'}>
    <aside className="sidebar" id="workspace-sidebar">
      <Brand />
      <Button className="sidebar-toggle" variant="outline" aria-label={toggleLabel} title={toggleLabel}
        aria-expanded={!sidebarCollapsed} aria-controls="workspace-sidebar" onClick={toggleSidebar}>
        {sidebarCollapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
      </Button>
      <nav aria-label="เมนูหลัก">
        {pages.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'}
          aria-label={label} title={sidebarCollapsed ? label : undefined}>
          <span className="nav-icon"><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span><span className="nav-label">{label}</span>
        </NavLink>)}
      </nav>
      <SignOutButton className="sidebar-sign-out" />
    </aside>
    <div className="workspace">
      <header className="topbar">
        <span className="topbar-label">{pageLabel}</span>
        <NavLink to="/profile" className="topbar-profile"
          aria-label={displayName ? `โปรไฟล์ของ ${displayName}` : undefined}>
          <AccountAvatar user={user} size="header" />
          <span className="topbar-profile-name">{displayName || 'โปรไฟล์'}</span>
        </NavLink>
      </header>
      <main key={pathname} className={pathname.replace(/\/$/, '') === '/studio'
        ? 'main-content route-enter studio-content' : 'main-content route-enter'}>
        {(gardenCheckIn.checkedIn || pathname === '/') && <Routes>
          <Route path="/" element={<Dashboard catalog={catalog} userId={user.id} onShowTips={tips.open} />} />
          <Route path="/studio" element={<Studio catalog={catalog} userId={user.id} />} />
          <Route path="/feedback" element={<WebsiteSatisfaction />} />
          <Route path="/exercise/:id" element={<ExercisePage catalog={catalog} />} />
          <Route path="/history" element={<History user={user} />} />
          <Route path="/garden" element={<GardenPage onGardenChange={gardenCheckIn.setGarden} />} />
          <Route path="/community" element={<Community />} />
          <Route path="/community/:postId" element={<Community />} />
          <Route path="/profile" element={<Account user={user} profileState={profileState} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>}
      </main>
      {pathname === '/' && gardenCheckIn.checkedIn &&
        <OfficeGardenShortcut garden={gardenCheckIn.garden} message={gardenCheckIn.message} />}
    </div>
    {gardenCheckIn.dialog}
    {showPrevention && <OfficePreventionDialog onClose={dismissPrevention} />}
    {gardenCheckIn.checkedIn && shareId &&
      <ShareWorkoutComposer key={shareId} sessionId={shareId} onClose={() => {
        const next = new URLSearchParams(params)
        next.delete('share')
        setParams(next, { replace: true })
      }} />}
    {tips.visible && gardenCheckIn.checkedIn && !showPrevention && <QuickTips hidePermanently={tips.hidePermanently} onDismiss={tips.dismiss} />}
    <WebsiteSatisfactionReminder userId={user.id}
      enabled={pathname === '/' && gardenCheckIn.checkedIn && !showPrevention && !tips.visible} />
  </div>
}

function Dashboard({ catalog, userId, onShowTips }: {
  catalog: ReturnType<typeof useExercises>
  userId: string
  onShowTips: () => void
}) {
  return <>
    <div className="page-heading dashboard-heading">
      <h1>ภาพรวมการฝึก</h1>
      <p>พักจากหน้าคอมและติดตามการบริหารร่างกายของคุณ</p>
      <Button className="dashboard-help" variant="ghost" onClick={onShowTips}>
        <CircleHelp size={15} aria-hidden="true" />วิธีใช้งาน
      </Button>
    </div>
    <section className="hero" aria-labelledby="hero-title">
      <DashboardMascot />
      <div className="hero-copy">
        <h2 id="hero-title">พักจากโต๊ะ<br className="hero-break" /> แล้วขยับร่างกาย</h2>
        <p>ยืดเหยียดในช่วงพักและดูท่าทางของตัวเอง<br className="hero-break" /> ผ่านกล้องระหว่างฝึก</p>
        <Button asChild>
          <Link to="/studio" data-quick-tip-target="open-studio"><Camera size={18} strokeWidth={2} />เปิดห้องฝึก</Link>
        </Button>
      </div>
    </section>
    <ResumeRoutineShortcuts userId={userId} />
    <WorkoutOverview userId={userId} />
    <OfficeSyndromeGuide />
    <OfficePainScoreGuide />
    <div className="dashboard-grid">
      <section className="panel prep-panel">
        <h2>เตรียมตัวก่อนฝึก</h2>
        <ul>
          {prepSteps.map(({ label, detail, icon: Icon, color }) => <li key={label}>
            <span className={`tile tile-${color}`}><Icon size={21} strokeWidth={1.8} /></span>
            <div><strong>{label}</strong><p>{detail}</p></div>
          </li>)}
        </ul>
      </section>
      <section className="panel catalog-panel">
        <h2>รายการท่า</h2>
        <ul className="exercise-list studio-choice-list">
          {Object.values(maneevejVariants).map(({ speed, name, description, url }) => <li key={speed}>
            <Link to={url}>
              <Layers size={17} aria-hidden="true" />
              <span><strong>{name}</strong><small>{description}</small></span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          </li>)}
          {catalog.exercises.map((exercise) => <li key={exercise.id}>
            <Link to={`/exercise/${exercise.id}`}><Dumbbell size={17} />{exercise.name}<ChevronRight size={16} /></Link>
          </li>)}
        </ul>
        {catalog.status === 'error' && <div className="catalog-empty" role="status">
          <span className="empty-illustration"><ClipboardList size={34} strokeWidth={1.6} /></span>
          <strong>โหลดรายการท่าเพิ่มเติมไม่สำเร็จ</strong>
        </div>}
      </section>
    </div>
  </>
}

function ResumeRoutineShortcuts({ userId }: { userId: string }) {
  const [drafts] = useState(() => Object.values(maneevejVariants).flatMap((variant) => {
    const draft = readRoutineDraft(routineDraftKey(userId, variant.speed))
    return draft ? [{ variant, draft }] : []
  }))
  if (drafts.length === 0) return null

  return <section className="resume-routine-list" aria-label="ชุดฝึกที่ค้างไว้">
    {drafts.map(({ variant, draft }) => {
      const { exerciseIndex, setNumber } = getRoutineStep(draft.session.roundIndex)
      return <div key={variant.speed} className="panel resume-routine-card">
        <div>
          <h2>{variant.name}</h2>
          <p>{draft.session.phase === 'rest' ? 'ถัดไป ' : ''}{maneevejExercises[exerciseIndex].name} · เซ็ต {setNumber}/{draft.session.setCount ?? setsPerRoutine}</p>
        </div>
        <Button asChild>
          <Link to={variant.url} aria-label={`ออกกำลังกายต่อ · ${variant.name}`}><Play size={17} aria-hidden="true" />ออกกำลังกายต่อ</Link>
        </Button>
      </div>
    })}
  </section>
}

function GardenPage({ onGardenChange }: { onGardenChange: (garden: Garden) => void }) {
  return <>
    <div className="page-heading">
      <h1>ดูแลต้นไม้</h1>
      <p>เช็กอินรับน้ำ ฝึกครบเซ็ตรับปุ๋ย แล้วกดใช้เพื่อเพิ่ม EXP ให้ต้นไม้</p>
    </div>
    <OfficeGarden onGardenChange={onGardenChange} />
  </>
}

function ExercisePage({ catalog }: { catalog: ReturnType<typeof useExercises> }) {
  const { id } = useParams()
  const exercise = catalog.exercises.find((item) => item.id === id)
  if (!exercise) return <div className="page-heading back-heading">
    <BackButton to="/" label="กลับไปที่ภาพรวม" />
    <h1>{catalog.status === 'loading' ? 'กำลังโหลดท่า' : 'ไม่พบข้อมูลท่า'}</h1>
  </div>
  const video = referenceVideoUrl(exercise.reference_video_key)
  return <>
    <div className="page-heading back-heading">
      <BackButton to="/" label="กลับไปที่ภาพรวม" />
      <div><h1>{exercise.name}</h1>{exercise.description && <p>{exercise.description}</p>}</div>
    </div>
    <section className="panel status-panel">
      <h2>คลิปตัวอย่าง</h2>
      {video ? <video className="reference-video" controls playsInline preload="metadata" src={video} />
        : <p>คลิปตัวอย่างอยู่ระหว่างเตรียม</p>}
      {exercise.camera_view && <p>มุมกล้องที่แนะนำ · {exercise.camera_view}</p>}
      <Button asChild><Link to={`/studio?exercise=${encodeURIComponent(exercise.id)}`}><Camera size={18} />เปิดห้องฝึก</Link></Button>
    </section>
  </>
}
