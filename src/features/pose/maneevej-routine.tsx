import { Camera, Check, ChevronDown, CircleCheck, Clapperboard, Focus, LogOut, Pause, Play, RotateCcw, ShieldCheck, SkipForward, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode, type Ref } from 'react'
import type { PoseLandmarkerResult } from '@mediapipe/tasks-vision'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import preparationClip from '../../assets/maneevej/get_ready.mp4'
import { BackButton } from '../../components/ui/back-button'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { WorkoutShareLink } from '../community/workout-share'
import { rewardManeevejFirstSet, saveManeevejRoutine, type ManeevejWorkout } from '../workout/save-maneevej-routine'
import { WorkoutPainAssessment } from '../workout/workout-pain-assessment'
import {
  createManeevejTracker, maneevejExercises, measureManeevej, updateManeevej, type ManeevejExercise,
} from './maneevej'
import {
  formatRoutineTime, getRestSeconds, getRoundScore, getRoundSeconds, getRoutineStep, initialSession, setsPerRoutine,
  pendingPainSet, routineReducer, routineRestSeconds, summarizeManeevej, totalRounds, type RecordedRound, type RoundResult,
} from './maneevej-session'
import { ReferencePreview } from './reference-preview'
import { measureRoundQuality, roundQualityTip } from './maneevej-scoring'
import { createManeevejFilter } from './maneevej-filter'
import { createManeevejFeedback, type ManeevejFeedback } from './maneevej-feedback'
import { useManeevejFeedbackSound, type FeedbackCue } from './maneevej-feedback-sound'
import { useCamera } from './use-camera'
import type { ManeevejVariant } from './maneevej-variants'
import { readRoutineDraft, routineDraftKey, type RoutineDraft, type RoutineRun } from './maneevej-draft'

export function ManeevejRoutine({ variant, userId }: {
  variant: ManeevejVariant; userId: string
}) {
  const navigate = useNavigate()
  const draftKey = routineDraftKey(userId, variant.speed)
  const [draft, setDraft] = useState(() => readRoutineDraft(draftKey))
  const [session, dispatch] = useReducer(routineReducer, initialSession)
  const [run, setRun] = useState<RoutineRun | null>(null)
  const [exitError, setExitError] = useState('')
  const [pausedAt, setPausedAt] = useState<number | null>(null)
  const pauseTime = useRef<number | null>(null)
  const pausedForExit = useRef(false)
  const [clipInfo, setClipInfo] = useState<{ roundIndex: number; duration: number | null } | null>(null)
  const [blockedSoundRound, setBlockedSoundRound] = useState<number | null>(null)
  const feedbackSound = useManeevejFeedbackSound()
  const title = useRef<HTMLHeadingElement>(null)
  const firstSetRewardAttempt = useRef<string | null>(null)
  const clipRef = useRef<HTMLVideoElement>(null)
  const clipAttempt = useRef(0)
  const { roundIndex } = session
  const { exerciseIndex, setNumber } = getRoutineStep(roundIndex)
  const exercise = maneevejExercises[exerciseIndex]
  const active = session.phase === 'active'
  const preparing = session.phase === 'ready'
  const resting = session.phase === 'rest'
  const done = session.phase === 'done'
  const assessmentSet = pendingPainSet(session)
  const inProgress = run !== null && (active || resting)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => inProgress &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  const lastStep = roundIndex === totalRounds - 1
  const previewRound = preparing && draft ? draft.session.roundIndex : roundIndex
  const previewExercise = maneevejExercises[getRoutineStep(previewRound).exerciseIndex]
  const clip = variant.clips[previewExercise.id]
  const clipDuration = !clip ? null : clipInfo?.roundIndex === roundIndex ? clipInfo.duration : undefined

  useEffect(() => {
    title.current?.focus()
  }, [session.phase, roundIndex, assessmentSet])

  useEffect(() => {
    if (!run || session.rounds.length !== maneevejExercises.length || firstSetRewardAttempt.current === run.id) return
    firstSetRewardAttempt.current = run.id
    // Saving the full workout also awards any missed first-set reward.
    void rewardManeevejFirstSet(run, session.rounds).catch(() => {})
  }, [run, session.rounds])

  function registerClipDuration(duration: number | null) {
    setClipInfo({ roundIndex: previewRound, duration })
  }

  const playRoundClip = useCallback(async (restart: boolean) => {
    const video = clipRef.current
    if (!video || pauseTime.current !== null) return null
    if (!restart && video.ended) return { duration: video.duration }
    const attempt = ++clipAttempt.current

    function isCurrent() {
      return clipAttempt.current === attempt && clipRef.current === video && pauseTime.current === null
    }

    if (restart && video.readyState > 0) video.currentTime = 0
    try {
      await video.play()
    } catch (error) {
      if (!isCurrent() || video.muted || video.error ||
        !(error instanceof DOMException) || error.name !== 'NotAllowedError') return null
      video.muted = true
      try {
        await video.play()
      } catch {
        return null
      }
    }
    if (!isCurrent()) return null
    setBlockedSoundRound(video.muted ? roundIndex : null)
    return { duration: video.duration }
  }, [roundIndex])

  function enableClipSound() {
    const video = clipRef.current
    if (!video || video.ended || pauseTime.current !== null) return
    video.muted = false
    void video.play().then(() => {
      if (clipRef.current === video) setBlockedSoundRound(null)
    }).catch(() => {
      if (clipRef.current === video && pauseTime.current === null) {
        video.muted = true
        void video.play().catch(() => {})
      }
    })
  }

  const finishRound = useCallback((result: RoundResult) => {
    if (pauseTime.current !== null) return
    dispatch({ type: 'finish', roundIndex, finishedAt: Date.now(), result })
  }, [roundIndex])

  const finishRest = useCallback(() => {
    if (pauseTime.current !== null) return
    dispatch({ type: 'rest-ended', roundIndex, now: Date.now() })
  }, [roundIndex])

  function skipRest() {
    if (pauseTime.current === null) dispatch({ type: 'skip-rest', roundIndex })
  }

  function startRoutine() {
    if (feedbackSound.enabled) feedbackSound.prepare()
    setBlockedSoundRound(null)
    setRun({ id: crypto.randomUUID(), startedAt: Date.now() })
    dispatch({ type: 'start', roundIndex })
  }

  const pauseRoutine = useCallback(() => {
    if (pauseTime.current !== null) return
    const now = Date.now()
    pauseTime.current = now
    clipAttempt.current++
    clipRef.current?.pause()
    setPausedAt(now)
  }, [])

  function resumeRoutine() {
    const previous = pauseTime.current
    if (previous === null) return
    if (feedbackSound.enabled) feedbackSound.prepare()
    if (resting) dispatch({ type: 'delay-rest', roundIndex, pausedMs: Math.max(0, Date.now() - previous) })
    pauseTime.current = null
    setPausedAt(null)
  }

  function resumeDraft(saved: RoutineDraft) {
    if (feedbackSound.enabled) feedbackSound.prepare()
    setRun(saved.run)
    setDraft(null)
    dispatch({ type: 'restore', session: {
      ...saved.session,
      restUntil: saved.session.phase === 'rest' ? Date.now() + saved.restRemainingMs : null,
    } })
  }

  useEffect(() => {
    if (blocker.state !== 'blocked' || pauseTime.current !== null) return
    pausedForExit.current = true
    pauseRoutine()
  }, [blocker.state, pauseRoutine])

  const saveDraft = useCallback(() => {
    if (!run) return false
    const restRemainingMs = session.restUntil === null ? 0 : Math.max(0, session.restUntil - (pauseTime.current ?? Date.now()))
    try {
      const checkpoint: RoutineDraft = { run, session, restRemainingMs }
      sessionStorage.setItem(draftKey, JSON.stringify(checkpoint))
      return true
    } catch {
      return false
    }
  }, [draftKey, run, session])

  useEffect(() => {
    if (!inProgress) return
    function confirmUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    function checkpointOnLeave() {
      saveDraft()
    }
    window.addEventListener('beforeunload', confirmUnload)
    window.addEventListener('pagehide', checkpointOnLeave)
    return () => {
      window.removeEventListener('beforeunload', confirmUnload)
      window.removeEventListener('pagehide', checkpointOnLeave)
    }
  }, [inProgress, saveDraft])

  function cancelExit() {
    if (blocker.state !== 'blocked') return
    setExitError('')
    if (pausedForExit.current) resumeRoutine()
    pausedForExit.current = false
    blocker.reset()
  }

  function exitRoutine() {
    if (blocker.state !== 'blocked') return
    if (saveDraft()) blocker.proceed()
    else setExitError('บันทึกชุดฝึกที่ค้างไว้ไม่ได้ คุณสามารถกลับไปฝึกต่อได้')
  }

  useEffect(() => {
    if (!done) return
    try { sessionStorage.removeItem(draftKey) }
    catch { /* The finished workout can still be saved. */ }
  }, [done, draftKey])

  const pauseControl = <Button variant={pausedAt === null ? 'outline' : 'primary'}
    onClick={pausedAt === null ? pauseRoutine : resumeRoutine}>
    {pausedAt === null ? <><Pause size={17} aria-hidden="true" />พักชั่วคราว</> : <><Play size={17} aria-hidden="true" />ฝึกต่อ</>}
  </Button>

  return <>
    <div className="page-heading back-heading studio-heading routine-top-heading">
      <BackButton label="กลับไปเลือกท่า" onClick={() => navigate('/studio')} />
      <h1>{variant.name}</h1>
      {inProgress && <Button className="routine-exit" variant="ghost" onClick={() => navigate('/studio')}>
        <LogOut size={17} aria-hidden="true" />ออกจากชุดฝึก
      </Button>}
    </div>
    <ol className="routine-progress" aria-label="ลำดับท่าในเซ็ต">
      {maneevejExercises.map(({ id, name }, index) => <li key={id} aria-current={!done && index === exerciseIndex ? 'step' : undefined}
        data-complete={(done || index < exerciseIndex) || undefined}>
        <span aria-hidden="true">{done || index < exerciseIndex ? <Check size={14} /> : index + 1}</span>{name}
      </li>)}
    </ol>
    {(active || done) && <div className="routine-heading">
      <p>{done ? `ครบทั้ง ${setsPerRoutine} เซ็ต · เซ็ตละ ${maneevejExercises.length} ท่า`
        : `เซ็ตที่ ${setNumber} / ${setsPerRoutine}`}</p>
      <h2 ref={title} tabIndex={-1}>{done ? `ฝึกครบ · ${variant.name}` : exercise.name}</h2>
    </div>}
    {preparing ? <section className="panel routine-preparation" aria-labelledby="routine-ready-title">
      <div className="routine-preparation-heading">
        <span className="tile" aria-hidden="true"><Focus size={22} /></span>
        <div>
          <h2 id="routine-ready-title" ref={title} tabIndex={-1}>เตรียมตัวก่อนฝึก</h2>
          <p>ฝึกท่าที่ 1–{maneevejExercises.length} ตามลำดับ จำนวน {setsPerRoutine} เซ็ต พัก {routineRestSeconds} วินาทีระหว่างท่าและระหว่างเซ็ต</p>
        </div>
      </div>
      <ReferencePreview src={preparationClip} exerciseName="เตรียมตัวก่อนฝึก" loop={false} muted={false} />
      <ol>
        <li><strong>จัดพื้นที่ให้พร้อม</strong><span>เว้นที่ให้กางแขนและขยับได้สะดวก</span></li>
        <li><strong>ตั้งกล้องไว้ด้านหน้า</strong><span>ให้เห็นไหล่ สะโพก และแขนทั้งสองข้างตลอดการฝึก</span></li>
        <li><strong>เตรียมตัวทำตามคลิป</strong><span>กดเริ่มและอนุญาตให้ใช้กล้องเมื่อเบราว์เซอร์ถาม คลิปจะเล่นจากต้นพร้อมตัวจับเวลาเมื่อกล้องพร้อม</span></li>
      </ol>
      {draft ? <div className="routine-draft">
        <p>ชุดที่ค้างไว้ · {maneevejExercises[getRoutineStep(draft.session.roundIndex).exerciseIndex].name} · เซ็ต {getRoutineStep(draft.session.roundIndex).setNumber}/{setsPerRoutine}</p>
        <Button onClick={() => resumeDraft(draft)} data-quick-tip-target="start-workout"><Play size={18} aria-hidden="true" />ฝึกต่อจากที่ค้างไว้</Button>
      </div> : <Button onClick={startRoutine} data-quick-tip-target="start-workout"><Camera size={18} aria-hidden="true" />เริ่มออกกำลังกาย</Button>}
    </section> : resting && session.restUntil !== null
      ? assessmentSet === null && <RoutineRest key={roundIndex} restUntil={session.restUntil} restSeconds={getRestSeconds(roundIndex)}
        setNumber={setNumber} betweenSets={exerciseIndex === 0} nextExercise={exercise.name} titleRef={title} onEnd={finishRest}
        pausedAt={pausedAt} pauseControl={pauseControl} onSkip={skipRest} />
      : done && run && <RoutineSummary run={run} rounds={session.rounds}
      onRestart={() => dispatch({ type: 'restart' })} />}
    {!done && <div className="studio-grid routine-grid" hidden={!active}>
      <RoutineReference key={`clip-${previewRound}`} exercise={previewExercise} src={clip} videoRef={clipRef}
        onDuration={registerClipDuration} onEnableSound={pausedAt === null && blockedSoundRound === roundIndex ? enableClipSound : undefined} />
      {active && <RoutineCamera key={roundIndex} exercise={exercise} setNumber={setNumber}
        clipDuration={clipDuration} onBegin={playRoundClip} onFinish={finishRound}
        pausedAt={pausedAt} lastStep={lastStep} soundEnabled={feedbackSound.enabled} onToggleSound={feedbackSound.toggle}
        playFeedbackSound={feedbackSound.play} pauseControl={pauseControl} />}
    </div>}
    {run && assessmentSet !== null && <WorkoutPainAssessment key={assessmentSet} run={run} setNumber={assessmentSet}
      rounds={session.rounds} onContinue={() => dispatch({ type: 'pain-assessed', roundIndex, now: Date.now() })} />}
    {blocker.state === 'blocked' && <ConfirmDialog title="ออกจากชุดฝึกหรือไม่?"
      description="จะเก็บท่าที่ทำเสร็จแล้วไว้ในแท็บนี้ คุณกลับมาฝึกต่อจากท่าที่ค้างผ่านปุ่มบนหน้าภาพรวมได้"
      confirmLabel="เก็บไว้แล้วออก" pendingLabel="กำลังออก"
      pending={false} error={exitError} onCancel={cancelExit} onConfirm={exitRoutine} />}
  </>
}

function RoutineSummary({ run, rounds, onRestart }: {
  run: Pick<ManeevejWorkout, 'id' | 'startedAt'>
  rounds: RecordedRound[]
  onRestart: () => void
}) {
  const [workout] = useState(() => ({ ...run, endedAt: Math.max(run.startedAt, Date.now()), rounds }))
  const [status, setStatus] = useState<'saving' | 'saved' | 'error'>('saving')
  const attempted = useRef(false)
  const pending = useRef(false)
  const summary = summarizeManeevej(rounds)

  const persist = useCallback(async () => {
    if (pending.current) return
    pending.current = true
    setStatus('saving')
    try {
      await saveManeevejRoutine(workout)
      setStatus('saved')
    } catch {
      setStatus('error')
    } finally {
      pending.current = false
    }
  }, [workout])

  useEffect(() => {
    if (attempted.current) return
    attempted.current = true
    void persist()
  }, [persist])

  return <section className="panel routine-summary" aria-labelledby="routine-result-title">
    <h3 id="routine-result-title">สรุปชุดฝึก</h3>
    <dl className="history-summary-metrics">
      <div><dt>คะแนนคุณภาพท่าเฉลี่ย</dt><dd>{summary.score === null ? '—' : `${summary.score}%`}</dd></div>
      <div><dt>เวลาฝึกจริง</dt><dd>{formatRoutineTime(summary.durationMs)}</dd></div>
    </dl>
    <p>คิดจากลำดับท่า 50% · มุมและช่วงเคลื่อนไหว 35% · การควบคุม 15%</p>
    {status === 'saving' && <p role="status">กำลังบันทึกลงประวัติ</p>}
    {status === 'error' && <p className="notice notice-error" role="alert">บันทึกลงประวัติไม่สำเร็จ คุณยังดูผลรายท่าและลองบันทึกอีกครั้งได้</p>}
    <details className="studio-demo-instructions">
      <summary>ดูคะแนนรายท่า <ChevronDown size={17} aria-hidden="true" /></summary>
      <ul>{summary.exercises.map(({ id, name, score, durationMs, rounds: exerciseRounds }, index) => {
        return <li key={id}>
          <span>{name}<small>{formatRoutineTime(durationMs)}</small>
            {exerciseRounds.map(({ roundIndex, score, quality }) => <small key={roundIndex} className="routine-score-breakdown">
              <strong>เซ็ต {getRoutineStep(roundIndex).setNumber} · {score === null ? 'ประเมินไม่ได้' : `${score}%`}</strong>
              {quality && <>
                <span>ลำดับ {quality.sequence}% · มุมและช่วงเคลื่อนไหว {quality.motion}% · ควบคุม {quality.control}%</span>
                <span>{roundQualityTip(maneevejExercises[index], quality)}</span>
              </>}
            </small>)}
            {id === 'backstroke' && <small>กล้องตรวจพบ · ซ้าย {exerciseRounds.reduce((count, round) => count + round.left, 0)}
              {' · '}ขวา {exerciseRounds.reduce((count, round) => count + round.right, 0)}</small>}</span>
          <strong>{score === null ? 'ประเมินไม่ได้' : `${score}%`}</strong>
        </li>
      })}</ul>
    </details>
    <div className="routine-actions">
      <Button variant="outline" disabled={status === 'saving'} onClick={onRestart}>
        <RotateCcw size={17} aria-hidden="true" />ฝึกชุดนี้อีกครั้ง
      </Button>
      {status === 'saved' && <Button asChild>
        <Link to={`/history?session=${workout.id}`} data-quick-tip-target="open-result">ดูรายละเอียดในประวัติ</Link>
      </Button>}
      {status === 'saved' && <WorkoutShareLink sessionId={workout.id} />}
      {status === 'error' && <Button onClick={() => void persist()} data-quick-tip-target="retry-save">ลองบันทึกอีกครั้ง</Button>}
    </div>
  </section>
}

function RoutineReference({ exercise, src, videoRef, onDuration, onEnableSound }: {
  exercise: ManeevejExercise
  src?: string
  videoRef: Ref<HTMLVideoElement>
  onDuration: (seconds: number | null) => void
  onEnableSound?: () => void
}) {
  return <section className="panel camera-panel studio-reference-panel" aria-labelledby="routine-reference-title">
    <div className="panel-heading">
      <h3 id="routine-reference-title">คลิปตัวอย่าง</h3>
      {onEnableSound && <Button variant="outline" onClick={onEnableSound}>
        <Volume2 size={16} aria-hidden="true" />เปิดเสียงคลิป
      </Button>}
    </div>
    {src ? <ReferencePreview src={src} exerciseName={exercise.name} videoRef={videoRef}
      automatic onDuration={onDuration} /> : <div className="studio-media-frame routine-clip-placeholder">
      <div className="camera-placeholder">
        <span className="camera-glyph"><Clapperboard size={28} strokeWidth={1.6} aria-hidden="true" /></span>
        <strong>คลิปอยู่ระหว่างเตรียม</strong>
        <span>ดูขั้นตอนของท่านี้ด้านล่างได้</span>
      </div>
    </div>}
    <details className="studio-demo-instructions" open={src ? undefined : true}>
      <summary>วิธีทำท่า <ChevronDown size={17} aria-hidden="true" /></summary>
      <ol>{exercise.steps.map((step) => <li key={step}>{step}</li>)}</ol>
    </details>
    <p className="studio-media-note"><Focus size={16} aria-hidden="true" /> ตั้งกล้อง{exercise.view}</p>
  </section>
}

function useCountdown(deadline: number | null, onEnd: () => void) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (deadline === null) return
    let timer: number
    function tick(endAt: number) {
      const current = Date.now()
      setNow(current)
      if (current >= endAt) onEnd()
      else timer = window.setTimeout(() => tick(endAt), Math.min(250, endAt - current))
    }
    tick(deadline)
    return () => window.clearTimeout(timer)
  }, [deadline, onEnd])

  return deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000))
}

function RoutineRest({ restUntil, restSeconds, setNumber, betweenSets, nextExercise, titleRef, onEnd, onSkip, pausedAt, pauseControl }: {
  restUntil: number
  restSeconds: number
  setNumber: number
  betweenSets: boolean
  nextExercise: string
  titleRef: Ref<HTMLHeadingElement>
  onEnd: () => void
  onSkip: () => void
  pausedAt: number | null
  pauseControl: ReactNode
}) {
  const running = useCountdown(pausedAt === null ? restUntil : null, onEnd)
  const remaining = pausedAt === null ? running ?? 0 : Math.max(0, Math.ceil((restUntil - pausedAt) / 1000))
  return <section className="panel routine-rest-countdown" aria-labelledby="routine-rest-title">
    <h2 id="routine-rest-title" ref={titleRef} tabIndex={-1}>{betweenSets ? `พักก่อนเซ็ตที่ ${setNumber}` : 'พักก่อนท่าถัดไป'}</h2>
    <p className="routine-timer" role="timer" aria-label="เวลาพักที่เหลือ">{remaining}<small>วินาที</small></p>
    <progress max={restSeconds} value={remaining} aria-label="เวลาพักที่เหลือเทียบกับเวลาพักทั้งหมด" />
    <p className="routine-rest-tip">{betweenSets
      ? 'พักแขนสักครู่ จิบน้ำได้ถ้าต้องการ'
      : 'ปล่อยแขนลง ผ่อนหัวไหล่ และหายใจตามปกติ'}</p>
    <p className="routine-rest-next"><strong>ถัดไป {nextExercise} · เซ็ต {setNumber}/{setsPerRoutine}</strong>
      <span>{pausedAt === null ? 'เริ่มอัตโนมัติเมื่อหมดเวลาพัก' : 'กดฝึกต่อเพื่อให้เวลาพักเดินต่อ'}</span>
    </p>
    <div className="routine-pause-control">
      {pauseControl}
      <Button onClick={onSkip} disabled={pausedAt !== null}><SkipForward size={17} aria-hidden="true" />ข้ามการพัก</Button>
    </div>
  </section>
}

function RoutineCamera({ exercise, setNumber, clipDuration, onBegin, onFinish, pausedAt, lastStep, soundEnabled, onToggleSound, playFeedbackSound, pauseControl }: {
  exercise: ManeevejExercise
  setNumber: number
  clipDuration: number | null | undefined
  onBegin: (restart: boolean) => Promise<{ duration: number } | null>
  onFinish: (result: RoundResult) => void
  pausedAt: number | null
  lastStep: boolean
  soundEnabled: boolean
  onToggleSound: () => void
  playFeedbackSound: (cue: FeedbackCue) => void
  pauseControl: ReactNode
}) {
  const tracker = useRef(createManeevejTracker())
  const trackFeedback = useRef(createManeevejFeedback())
  const [feedback, setFeedback] = useState<ManeevejFeedback>()
  const displayed = useRef<ManeevejFeedback | undefined>(undefined)
  const sounded = useRef(new Set<string>())
  const [roundClock, setRoundClock] = useState<{
    durationMs: number; deadline: number | null; remainingMs: number
  } | null>(null)
  const [needsPlayback, setNeedsPlayback] = useState(false)
  const startingPlayback = useRef<symbol | null>(null)
  const finished = useRef(false)
  const [filterPose] = useState(createManeevejFilter)
  const finish = useCallback(() => {
    if (finished.current || !roundClock || roundClock.deadline === null || pausedAt !== null) return
    const { left, right, bestPhases, stage, visibleMs } = tracker.current
    const elapsedMs = roundClock.durationMs
    const quality = measureRoundQuality(exercise, bestPhases, stage > 0)
    const score = getRoundScore(quality, visibleMs, elapsedMs)
    finished.current = true
    onFinish({ left, right, score, elapsedMs, quality: score === null ? null : quality })
  }, [exercise, onFinish, pausedAt, roundClock])

  const camera = useCamera(useCallback((result: PoseLandmarkerResult | null, timestamp: number) => {
    if (finished.current || roundClock?.deadline == null || pausedAt !== null || tracker.current.reps > 0) return
    const state = tracker.current
    const pose = result ? measureManeevej(result.landmarks[0] ?? [], result.worldLandmarks[0] ?? []) : null
    const next = trackFeedback.current(updateManeevej(exercise.id, state, filterPose(pose, timestamp), timestamp), timestamp)
    if (!next || next === displayed.current) return
    displayed.current = next
    setFeedback(next)
    const cue = next.status === 'complete' || next.status === 'passed' ? 'passed'
      : next.status === 'adjust' ? 'adjust' : null
    if (!cue) return
    const soundKey = `${cue}:${next.stage}:${next.message ?? ''}`
    if (sounded.current.has(soundKey)) return
    sounded.current.add(soundKey)
    if (roundClock.deadline - Date.now() > 3000) playFeedbackSound(cue)
  }, [exercise.id, filterPose, pausedAt, playFeedbackSound, roundClock]))
  const startCamera = camera.start
  const stopCamera = camera.stop
  const live = camera.status === 'live'
  const preview = pausedAt === null && (live || camera.status === 'loading')

  useEffect(() => {
    if (pausedAt === null) {
      startCamera()
      return
    }
    const now = pausedAt
    startingPlayback.current = null
    setNeedsPlayback(false)
    setRoundClock((clock) => clock?.deadline != null
      ? { ...clock, deadline: null, remainingMs: Math.max(0, clock.deadline - now) } : clock)
    Object.assign(tracker.current, { timestamp: null, lastVisibleAt: null, stableSince: null, candidate: null, tracking: false })
    filterPose(null, performance.now())
    if (tracker.current.reps === 0) {
      trackFeedback.current = createManeevejFeedback()
      displayed.current = undefined
      setFeedback(undefined)
    }
    stopCamera()
  }, [filterPose, pausedAt, startCamera, stopCamera])

  const canStart = pausedAt === null && roundClock?.deadline == null &&
    (live || (roundClock === null && camera.status === 'error'))
  const beginPlayback = useCallback(async () => {
    if (!canStart || startingPlayback.current) return
    const request = Symbol()
    startingPlayback.current = request
    const playback = clipDuration === null ? null : await onBegin(roundClock === null)
    if (startingPlayback.current !== request) return
    startingPlayback.current = null
    if (clipDuration !== null && !playback) {
      setNeedsPlayback(true)
      return
    }
    setNeedsPlayback(false)
    const durationMs = roundClock?.durationMs ?? Math.round(getRoundSeconds(playback?.duration ?? clipDuration ?? null) * 1000)
    const remainingMs = roundClock?.remainingMs ?? durationMs
    setRoundClock({ deadline: Date.now() + remainingMs, durationMs, remainingMs })
  }, [canStart, clipDuration, onBegin, roundClock])

  useEffect(() => () => { startingPlayback.current = null }, [])
  useEffect(() => {
    if (!needsPlayback || clipDuration === null) void beginPlayback()
  }, [beginPlayback, clipDuration, needsPlayback])

  const running = useCountdown(pausedAt === null ? roundClock?.deadline ?? null : null, finish)
  const frozenMs = roundClock?.deadline != null && pausedAt !== null
    ? Math.max(0, roundClock.deadline - pausedAt) : roundClock?.remainingMs
  const frozen = pausedAt !== null || roundClock?.deadline === null
  const remaining = frozen && frozenMs !== undefined ? Math.ceil(frozenMs / 1000) : running
  const endingSoon = !frozen && remaining !== null && remaining > 0 && remaining <= 3

  const cameraMessage = pausedAt !== null ? 'พักชั่วคราว'
    : camera.status === 'error' ? 'เปิดกล้องหรือระบบติดตามไม่สำเร็จ'
    : camera.status === 'loading' ? 'กำลังโหลดระบบตรวจจับท่าทาง'
    : !live ? 'กำลังเตรียมกล้อง'
    : 'กำลังโหลดคลิปตัวอย่าง'

  return <>
    <section className="panel camera-panel studio-camera-panel" aria-labelledby="routine-camera-title">
      <div className="panel-heading">
        <h3 id="routine-camera-title">ภาพจากกล้อง</h3>
        <span className={live && pausedAt === null ? 'camera-badge camera-badge-live' : 'camera-badge'}><span />{pausedAt !== null ? 'พักอยู่' : live ? 'เปิดอยู่' : camera.enabled ? 'กำลังเปิด' : 'ปิดอยู่'}</span>
      </div>
      <div className={preview ? 'studio-media-frame camera-frame camera-frame-live' : 'studio-media-frame camera-frame'}>
        <video ref={camera.videoRef} playsInline muted autoPlay hidden={!preview} aria-label="ภาพจากกล้อง" />
        <canvas ref={camera.canvasRef} hidden={!preview} aria-hidden="true" />
        {(preview || roundClock) && <dl className="studio-live-metrics">
          <div><dt className="sr-only">เซ็ตปัจจุบัน</dt><dd>เซ็ต {setNumber}/{setsPerRoutine}</dd></div>
          <div><dt className="sr-only">เวลาฝึกที่เหลือ</dt>
            <dd role="timer" aria-label="เวลาฝึกที่เหลือ">{remaining === null ? '—' : formatRoutineTime(remaining * 1000)}</dd>
          </div>
        </dl>}
        {!preview && <div className="camera-placeholder">
          <span className="camera-glyph"><Camera size={29} strokeWidth={1.6} aria-hidden="true" /></span>
          <strong>{cameraMessage}</strong>
        </div>}
        {endingSoon && <>
          <div className="routine-round-countdown" aria-hidden="true">
            <span>{lastStep ? 'จบชุดใน' : 'เริ่มพักใน'}</span>
            <strong>{remaining}</strong>
          </div>
          <span className="sr-only" role="status">{lastStep ? 'ใกล้จบชุดฝึก' : 'ใกล้ถึงช่วงพัก'}</span>
        </>}
      </div>
      <div className="routine-pause-control">{pauseControl}</div>
      {needsPlayback && canStart && <div className="routine-clip-retry">
        <p role="status">กดเล่นคลิปเพื่อให้เวลาฝึกเริ่มเดิน</p>
        <Button onClick={() => void beginPlayback()}><Play size={17} aria-hidden="true" />เล่นคลิปตัวอย่าง</Button>
      </div>}
      {live && !frozen && roundClock && <RoutineFeedback exercise={exercise} feedback={feedback}
        soundEnabled={soundEnabled} onToggleSound={onToggleSound} />}
      {preview && !roundClock && !needsPlayback && <p className="routine-feedback-wait" role="status">{cameraMessage}</p>}
      {camera.error && <p className="notice notice-error" role="alert">{camera.error}</p>}
      {camera.status === 'error' && <div className="studio-workout-actions">
        <Button variant="outline" onClick={startCamera}>ลองเปิดกล้องอีกครั้ง</Button>
      </div>}
    </section>
    <aside className="studio-aside routine-tracking" aria-label="สถานะการตรวจจับ">
      <section className="panel studio-info">
        <span className="tile tile-mint"><Focus size={17} aria-hidden="true" /></span>
        <div>
          <h3>การฝึกอัตโนมัติ</h3>
          <p>{pausedAt === null ? 'หมดเวลาแล้วระบบจะไปต่ออัตโนมัติ' : 'กดฝึกต่อเมื่อต้องการกลับมา'}</p>
        </div>
      </section>
      <p className="privacy-note"><ShieldCheck size={17} aria-hidden="true" />ภาพจากกล้องประมวลผลบนอุปกรณ์ของคุณ</p>
    </aside>
  </>
}

function RoutineFeedback({ exercise, feedback, soundEnabled, onToggleSound }: {
  exercise: ManeevejExercise
  feedback: ManeevejFeedback | undefined
  soundEnabled: boolean
  onToggleSound: () => void
}) {
  const { status = 'missing', stage = 0, message } = feedback ?? {}
  const passed = status === 'passed' || status === 'complete'
  const missing = status === 'missing' || status === 'recovering'
  const Icon = passed ? CircleCheck : status === 'adjust' ? TriangleAlert : missing ? Camera : Focus
  const label = status === 'complete' ? 'ตรวจพบครบแล้ว' : status === 'passed' ? 'ผ่านขั้นนี้'
    : status === 'adjust' ? 'ลองปรับท่า' : missing ? 'กล้องเห็นไม่ครบ' : 'กำลังทำ'
  const instruction = status === 'complete' ? 'ตรวจจับการเคลื่อนไหวครบลำดับแล้ว'
    : status === 'adjust' ? message
    : missing ? exercise.id === 'backstroke' ? 'หันด้านข้างให้เห็นไหล่ สะโพก ศอก และข้อมือฝั่งที่ฝึก'
      : 'จัดกล้องให้เห็นไหล่ สะโพก ศอก และข้อมือทั้งสองข้าง'
    : exercise.steps[stage]

  return <section className="routine-feedback" data-feedback={status} aria-label="คำแนะนำท่าทางสด">
    <div className="routine-feedback-main">
      <span className="routine-feedback-icon"><Icon size={20} aria-hidden="true" /></span>
      <div className="routine-feedback-copy">
        <p className="routine-feedback-step">{exercise.name} · ขั้น {stage + 1}/{exercise.steps.length}</p>
        <strong>{label}</strong>
        <p>{instruction}</p>
      </div>
    </div>
    <Button variant="ghost" className="routine-feedback-sound" aria-pressed={soundEnabled}
      aria-label="เสียงคำแนะนำ" title={soundEnabled ? 'ปิดเสียงคำแนะนำ' : 'เปิดเสียงคำแนะนำ'} onClick={onToggleSound}>
      {soundEnabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
    </Button>
    <span className="sr-only" role="status">{label} · {instruction}</span>
  </section>
}
