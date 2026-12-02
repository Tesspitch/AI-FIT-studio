import { Camera, Check, ChevronDown, CircleCheck, Clapperboard, Focus, RotateCcw, ShieldCheck, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState, type Ref } from 'react'
import type { PoseLandmarkerResult } from '@mediapipe/tasks-vision'
import { Link, useNavigate } from 'react-router-dom'
import sawasdeeClip from '../../assets/maneevej/1.mp4'
import moPaengClip from '../../assets/maneevej/2.mp4'
import removeShirtClip from '../../assets/maneevej/3.mp4'
import backstrokeClip from '../../assets/maneevej/4.mp4'
import releaseEnergyClip from '../../assets/maneevej/5.mp4'
import preparationClip from '../../assets/maneevej/get_ready.mp4'
import { BackButton } from '../../components/ui/back-button'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { WorkoutShareLink } from '../community/workout-share'
import { rewardManeevejFirstSet, saveManeevejRoutine, type ManeevejWorkout } from '../workout/save-maneevej-routine'
import {
  createManeevejTracker, maneevejExercises, measureManeevej, updateManeevej, type ManeevejExercise,
} from './maneevej'
import {
  formatRoutineTime, getRestSeconds, getRoundScore, getRoundSeconds, getRoutineStep, initialSession, setsPerRoutine,
  routineReducer, routineRestSeconds, summarizeManeevej, totalRounds, type RecordedRound, type RoundResult,
} from './maneevej-session'
import { ReferencePreview } from './reference-preview'
import { measureRoundQuality, roundQualityTip } from './maneevej-scoring'
import { createManeevejFilter } from './maneevej-filter'
import { createManeevejFeedback, type ManeevejFeedback } from './maneevej-feedback'
import { useManeevejFeedbackSound, type FeedbackCue } from './maneevej-feedback-sound'
import { useCamera } from './use-camera'

const demoClips: Record<ManeevejExercise['id'], string> = {
  sawasdee: sawasdeeClip,
  'mo-paeng': moPaengClip,
  'remove-shirt': removeShirtClip,
  backstroke: backstrokeClip,
  'release-energy': releaseEnergyClip,
}

export function ManeevejRoutine({ onRoutineSaved }: { onRoutineSaved: () => void }) {
  const navigate = useNavigate()
  const [session, dispatch] = useReducer(routineReducer, initialSession)
  const [run, setRun] = useState<Pick<ManeevejWorkout, 'id' | 'startedAt'> | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [clipInfo, setClipInfo] = useState<{ roundIndex: number; duration: number | null } | null>(null)
  const [blockedSoundRound, setBlockedSoundRound] = useState<number | null>(null)
  const feedbackSound = useManeevejFeedbackSound()
  const title = useRef<HTMLHeadingElement>(null)
  const firstSetRewardAttempt = useRef<string | null>(null)
  const clipRef = useRef<HTMLVideoElement>(null)
  const { roundIndex } = session
  const { exerciseIndex, setNumber } = getRoutineStep(roundIndex)
  const exercise = maneevejExercises[exerciseIndex]
  const clip = exercise && demoClips[exercise.id]
  const clipDuration = !clip ? null : clipInfo?.roundIndex === roundIndex ? clipInfo.duration : undefined
  const active = session.phase === 'active'
  const preparing = session.phase === 'ready'
  const resting = session.phase === 'rest'
  const done = session.phase === 'done'
  const lastStep = roundIndex === totalRounds - 1

  useEffect(() => {
    title.current?.focus()
  }, [session.phase, roundIndex])

  useEffect(() => {
    if (!run || session.rounds.length !== maneevejExercises.length || firstSetRewardAttempt.current === run.id) return
    firstSetRewardAttempt.current = run.id
    // Saving the full workout also awards any missed first-set reward.
    void rewardManeevejFirstSet(run, session.rounds).catch(() => {})
  }, [run, session.rounds])

  function registerClipDuration(duration: number | null) {
    setClipInfo({ roundIndex, duration })
  }

  const playRoundClip = useCallback(() => {
    const video = clipRef.current
    if (!video) return
    video.currentTime = 0
    void video.play().catch((error: unknown) => {
      if (clipRef.current !== video || !(error instanceof DOMException) || error.name !== 'NotAllowedError') return
      video.muted = true
      setBlockedSoundRound(roundIndex)
      void video.play().catch(() => {})
    })
  }, [roundIndex])

  function enableClipSound() {
    const video = clipRef.current
    if (!video || video.ended) return
    video.muted = false
    void video.play().then(() => {
      if (clipRef.current === video) setBlockedSoundRound(null)
    }).catch(() => {
      if (clipRef.current === video) {
        video.muted = true
        void video.play().catch(() => {})
      }
    })
  }

  const finishRound = useCallback((result: RoundResult) => {
    dispatch({ type: 'finish', roundIndex, finishedAt: Date.now(), result })
  }, [roundIndex])

  const finishRest = useCallback(() => {
    dispatch({ type: 'rest-ended', roundIndex, now: Date.now() })
  }, [roundIndex])

  function startRoutine() {
    if (feedbackSound.enabled) feedbackSound.prepare()
    setClipInfo(null)
    setBlockedSoundRound(null)
    setRun({ id: crypto.randomUUID(), startedAt: Date.now() })
    dispatch({ type: 'start', roundIndex })
  }

  return <>
    <div className="page-heading back-heading studio-heading">
      <BackButton label="กลับไปเลือกท่า" onClick={() => !done && (active || roundIndex > 0)
        ? setConfirmExit(true) : navigate('/studio')} />
      <h1>ชุดบริหารมณีเวช</h1>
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
      <h2 ref={title} tabIndex={-1}>{done ? 'จบชุดบริหารมณีเวช' : exercise.name}</h2>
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
      <Button onClick={startRoutine}><Camera size={18} aria-hidden="true" />เริ่มออกกำลังกาย</Button>
    </section> : resting && session.restUntil !== null
      ? <RoutineRest key={roundIndex} restUntil={session.restUntil} restSeconds={getRestSeconds(roundIndex)}
        setNumber={setNumber} betweenSets={exerciseIndex === 0} nextExercise={exercise.name} titleRef={title} onEnd={finishRest} />
      : active ? <div className="studio-grid routine-grid">
      <RoutineReference key={`clip-${roundIndex}`} exercise={exercise} src={clip} videoRef={clipRef}
        onDuration={registerClipDuration} onEnableSound={blockedSoundRound === roundIndex ? enableClipSound : undefined} />
      <RoutineCamera key={roundIndex} exercise={exercise} setNumber={setNumber}
        clipDuration={clipDuration} onBegin={playRoundClip} onFinish={finishRound}
        lastStep={lastStep} soundEnabled={feedbackSound.enabled} onToggleSound={feedbackSound.toggle}
        playFeedbackSound={feedbackSound.play} />
    </div> : run && <RoutineSummary run={run} rounds={session.rounds} onRoutineSaved={onRoutineSaved}
      onRestart={() => dispatch({ type: 'restart' })} />}
    {confirmExit && <ConfirmDialog title="ออกจากชุดฝึกหรือไม่?"
      description="หากออกตอนนี้ คุณจะต้องเริ่มชุดใหม่" confirmLabel="ออกจากชุดฝึก" pendingLabel="กำลังออก"
      pending={false} onCancel={() => setConfirmExit(false)} onConfirm={() => navigate('/studio')} />}
  </>
}

function RoutineSummary({ run, rounds, onRestart, onRoutineSaved }: {
  run: Pick<ManeevejWorkout, 'id' | 'startedAt'>
  rounds: RecordedRound[]
  onRestart: () => void
  onRoutineSaved: () => void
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
      onRoutineSaved()
    } catch {
      setStatus('error')
    } finally {
      pending.current = false
    }
  }, [onRoutineSaved, workout])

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
      {status === 'saved' && <Button asChild><Link to={`/history?session=${workout.id}`}>ดูรายละเอียดในประวัติ</Link></Button>}
      {status === 'saved' && <WorkoutShareLink sessionId={workout.id} />}
      {status === 'error' && <Button onClick={() => void persist()}>ลองบันทึกอีกครั้ง</Button>}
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

function RoutineRest({ restUntil, restSeconds, setNumber, betweenSets, nextExercise, titleRef, onEnd }: {
  restUntil: number
  restSeconds: number
  setNumber: number
  betweenSets: boolean
  nextExercise: string
  titleRef: Ref<HTMLHeadingElement>
  onEnd: () => void
}) {
  const remaining = useCountdown(restUntil, onEnd) ?? 0
  return <section className="panel routine-rest-countdown" aria-labelledby="routine-rest-title">
    <h2 id="routine-rest-title" ref={titleRef} tabIndex={-1}>{betweenSets ? `พักก่อนเซ็ตที่ ${setNumber}` : 'พักก่อนท่าถัดไป'}</h2>
    <p className="routine-timer" role="timer" aria-label="เวลาพักที่เหลือ">{remaining}<small>วินาที</small></p>
    <progress max={restSeconds} value={remaining} aria-label="เวลาพักที่เหลือเทียบกับเวลาพักทั้งหมด" />
    <p className="routine-rest-tip">{betweenSets
      ? 'พักแขนสักครู่ จิบน้ำได้ถ้าต้องการ'
      : 'ปล่อยแขนลง ผ่อนหัวไหล่ และหายใจตามปกติ'}</p>
    <p className="routine-rest-next"><strong>ถัดไป {nextExercise} · เซ็ต {setNumber}/{setsPerRoutine}</strong>
      <span>เริ่มอัตโนมัติเมื่อหมดเวลาพัก</span>
    </p>
  </section>
}

function RoutineCamera({ exercise, setNumber, clipDuration, onBegin, onFinish, lastStep, soundEnabled, onToggleSound, playFeedbackSound }: {
  exercise: ManeevejExercise
  setNumber: number
  clipDuration: number | null | undefined
  onBegin: () => void
  onFinish: (result: RoundResult) => void
  lastStep: boolean
  soundEnabled: boolean
  onToggleSound: () => void
  playFeedbackSound: (cue: FeedbackCue) => void
}) {
  const tracker = useRef(createManeevejTracker())
  const [trackFeedback] = useState(createManeevejFeedback)
  const [feedback, setFeedback] = useState<ManeevejFeedback>()
  const displayed = useRef<ManeevejFeedback | undefined>(undefined)
  const sounded = useRef(new Set<string>())
  const [roundClock, setRoundClock] = useState<{ deadline: number; durationMs: number } | null>(null)
  const [clipTimedOut, setClipTimedOut] = useState(false)
  const started = useRef(false)
  const finished = useRef(false)
  const [filterPose] = useState(createManeevejFilter)
  const finish = useCallback(() => {
    if (finished.current || !roundClock) return
    const { left, right, bestPhases, stage, visibleMs } = tracker.current
    const elapsedMs = roundClock.durationMs
    const quality = measureRoundQuality(exercise, bestPhases, stage > 0)
    const score = getRoundScore(quality, visibleMs, elapsedMs)
    finished.current = true
    onFinish({ left, right, score, elapsedMs, quality: score === null ? null : quality })
  }, [exercise, onFinish, roundClock])

  const camera = useCamera(useCallback((result: PoseLandmarkerResult | null, timestamp: number) => {
    if (finished.current || !started.current || tracker.current.reps > 0) return
    const state = tracker.current
    const pose = result ? measureManeevej(result.landmarks[0] ?? [], result.worldLandmarks[0] ?? []) : null
    const next = trackFeedback(updateManeevej(exercise.id, state, filterPose(pose, timestamp), timestamp), timestamp)
    if (!next || next === displayed.current) return
    displayed.current = next
    setFeedback(next)
    const cue = next.status === 'complete' || next.status === 'passed' ? 'passed'
      : next.status === 'adjust' ? 'adjust' : null
    if (!cue) return
    const soundKey = `${cue}:${next.stage}:${next.message ?? ''}`
    if (sounded.current.has(soundKey)) return
    sounded.current.add(soundKey)
    if (roundClock && roundClock.deadline - Date.now() > 3000) playFeedbackSound(cue)
  }, [exercise.id, filterPose, playFeedbackSound, roundClock, trackFeedback]))
  const startCamera = camera.start
  const live = camera.status === 'live'
  const preview = live || camera.status === 'loading'
  const waitingForClip = clipDuration === undefined && !clipTimedOut

  useEffect(() => {
    startCamera()
  }, [startCamera])

  useEffect(() => {
    if (clipDuration !== undefined) return
    const timer = window.setTimeout(() => setClipTimedOut(true), 5000)
    return () => window.clearTimeout(timer)
  }, [clipDuration])

  useEffect(() => {
    if (started.current || waitingForClip || (!live && camera.status !== 'error')) return
    const durationMs = Math.round(getRoundSeconds(clipDuration ?? null) * 1000)
    started.current = true
    setRoundClock({ deadline: Date.now() + durationMs, durationMs })
    onBegin()
  }, [camera.status, clipDuration, live, onBegin, waitingForClip])

  const remaining = useCountdown(roundClock?.deadline ?? null, finish)
  const endingSoon = remaining !== null && remaining > 0 && remaining <= 3

  const cameraMessage = camera.status === 'error' ? 'เปิดกล้องหรือระบบติดตามไม่สำเร็จ'
    : camera.status === 'loading' ? 'กำลังโหลดระบบตรวจจับท่าทาง'
    : !live ? 'กำลังเตรียมกล้อง'
    : 'กำลังเตรียมคลิป'

  return <>
    <section className="panel camera-panel studio-camera-panel" aria-labelledby="routine-camera-title">
      <div className="panel-heading">
        <h3 id="routine-camera-title">ภาพจากกล้อง</h3>
        <span className={live ? 'camera-badge camera-badge-live' : 'camera-badge'}><span />{live ? 'เปิดอยู่' : camera.enabled ? 'กำลังเปิด' : 'ปิดอยู่'}</span>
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
      {live && roundClock && <RoutineFeedback exercise={exercise} feedback={feedback}
        soundEnabled={soundEnabled} onToggleSound={onToggleSound} />}
      {live && !roundClock && <p className="routine-feedback-wait" role="status">{cameraMessage}</p>}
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
          <p>หมดเวลาแล้วระบบจะไปต่ออัตโนมัติ</p>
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
