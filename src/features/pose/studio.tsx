import { Camera, ChevronRight, Clapperboard, Dumbbell, Focus, Layers, ScanLine, ShieldCheck, VideoOff } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { BackButton } from '../../components/ui/back-button'
import { referenceVideoUrl } from '../../lib/supabase'
import type { Exercise, useExercises } from '../exercises/use-exercises'
import { ManeevejRoutine } from './maneevej-routine'
import { maneevejVariants } from './maneevej-variants'
import { ReferencePreview } from './reference-preview'
import { useCamera } from './use-camera'

export function Studio({ catalog, userId, onRoutineSaved }: { catalog: ReturnType<typeof useExercises>; userId: string; onRoutineSaved: () => void }) {
  const [params] = useSearchParams()
  if (params.get('routine') === 'maneevej') {
    const variant = params.get('speed') === 'fast' ? maneevejVariants.fast : maneevejVariants.slow
    return <ManeevejRoutine key={userId + ':' + variant.speed} userId={userId} variant={variant} onRoutineSaved={onRoutineSaved} />
  }
  const selectedId = params.get('exercise')
  const exercise = catalog.exercises.find(({ id }) => id === selectedId)
  if (!exercise) return <ExercisePicker catalog={catalog} hasInvalidSelection={Boolean(selectedId)} />

  return <StudioWorkout key={exercise.id} exercise={exercise} />
}

function ExercisePicker({ catalog, hasInvalidSelection }: {
  catalog: ReturnType<typeof useExercises>
  hasInvalidSelection: boolean
}) {
  return <>
    <div className="page-heading">
      <h1>เลือกท่าออกกำลังกาย</h1>
      <p>เลือกท่าที่ต้องการฝึกเพื่อเข้าห้องฝึก</p>
    </div>
    <section className="panel status-panel" aria-labelledby="studio-picker-title">
      <h2 id="studio-picker-title">รายการท่า</h2>
      <ul className="exercise-list studio-choice-list">
        {Object.values(maneevejVariants).map(({ speed, name, url }) => <li key={speed}>
          <Link to={url} data-quick-tip-target={speed === 'slow' ? 'choose-exercise' : undefined}>
            <Layers size={19} aria-hidden="true" />
            <span><strong>{name}</strong><small>2 เซ็ต พร้อมช่วงพัก</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>)}
        {catalog.exercises.map(({ id, name, description }) => <li key={id}>
          <Link to={`?exercise=${encodeURIComponent(id)}`}>
            <Dumbbell size={19} aria-hidden="true" />
            <span><strong>{name}</strong>{description && <small>{description}</small>}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
      {catalog.status === 'loading' && <p role="status">กำลังโหลดรายการท่าเพิ่มเติม</p>}
      {catalog.status === 'error' && <p role="status">โหลดรายการท่าเพิ่มเติมไม่สำเร็จ</p>}
      {hasInvalidSelection && catalog.status === 'ready' && <p role="status">ไม่พบท่าที่เลือก กรุณาเลือกจากรายการ</p>}
    </section>
  </>
}

function StudioWorkout({ exercise }: { exercise: Exercise }) {
  const videoUrl = referenceVideoUrl(exercise.reference_video_key)
  const camera = useCamera()
  const message = camera.status === 'live'
    ? {
        ready: 'เห็นข้อต่อหลักครบแล้ว',
        adjust: 'ถอยออกเล็กน้อย ให้เห็นไหล่ สะโพก เข่า และข้อเท้า',
        missing: 'ยืนหันเข้าหากล้องและจัดตัวให้อยู่ในกรอบ',
      }[camera.quality]
    : {
        idle: 'กล้องยังปิดอยู่',
        requesting: 'กำลังรอสิทธิ์เข้าถึงกล้อง',
        loading: 'กำลังโหลดระบบตรวจจับท่าทาง',
        error: 'เปิดกล้องไม่สำเร็จ',
      }[camera.status]
  const preview = camera.status === 'live' || camera.status === 'loading'
  return <>
    <div className="page-heading back-heading studio-heading">
      <BackButton label="กลับไปเลือกท่า" to="/studio" />
      <h1>ห้องฝึก</h1>
    </div>
    <div className="studio-grid">
      <section className="panel camera-panel studio-reference-panel" aria-labelledby="reference-title">
        <div className="panel-heading">
          <h2 id="reference-title">คลิปตัวอย่าง</h2>
          {videoUrl && <span className="camera-badge">เล่นวนซ้ำ</span>}
        </div>
        {videoUrl ? <ReferencePreview key={videoUrl} src={videoUrl}
          exerciseName={exercise.name} /> :
          <div className="studio-media-frame">
            <div className="camera-placeholder" role="status">
              <span className="camera-glyph"><Clapperboard size={29} strokeWidth={1.6} aria-hidden="true" /></span>
              <strong>คลิปตัวอย่างอยู่ระหว่างเตรียม</strong>
              <span>{exercise.name}</span>
            </div>
          </div>}
        {exercise.camera_view && <p className="studio-media-note">มุมกล้องที่แนะนำ · {exercise.camera_view}</p>}
      </section>
      <section className="panel camera-panel studio-camera-panel" aria-labelledby="camera-title">
        <div className="panel-heading">
          <h2 id="camera-title">ภาพจากกล้อง</h2>
          <span className={preview ? 'camera-badge camera-badge-live' : 'camera-badge'}>
            <span />{preview ? 'เปิดอยู่' : camera.enabled ? 'กำลังเปิด' : 'ปิดอยู่'}
          </span>
        </div>
        <div className={preview ? 'studio-media-frame camera-frame camera-frame-live' : 'studio-media-frame camera-frame'}>
          <video ref={camera.videoRef} playsInline muted autoPlay hidden={!preview} aria-label="ภาพจากกล้อง" />
          <canvas ref={camera.canvasRef} hidden={!preview} aria-hidden="true" />
          {!preview && <div className="camera-placeholder">
            <button type="button" className="camera-glyph camera-trigger" aria-label="เปิดกล้อง"
              disabled={camera.enabled} onClick={camera.start}>
              <Camera size={32} strokeWidth={1.6} aria-hidden="true" />
            </button>
            <strong>เตรียมกล้องให้พร้อม</strong>
            <span>{camera.enabled ? 'กำลังรอสิทธิ์เข้าถึงกล้อง' : 'แตะไอคอนเพื่อเปิดกล้อง'}</span>
          </div>}
        </div>
        {(camera.enabled || camera.devices.length > 1) && <div className="camera-actions">
          {camera.devices.length > 1 && <label className="camera-select">
            <span>กล้อง</span>
            <select value={camera.deviceId} onChange={(event) => camera.selectDevice(event.target.value)}>
              <option value="">ค่าเริ่มต้น</option>
              {camera.devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>
                {device.label || `กล้อง ${index + 1}`}
              </option>)}
            </select>
          </label>}
          {camera.enabled && <Button variant="outline" onClick={camera.stop}><VideoOff size={17} />ปิดกล้อง</Button>}
        </div>}
        {camera.error && <p className="notice notice-error" role="alert">{camera.error}</p>}
      </section>
      <aside className="studio-aside" aria-label="สถานะและการจัดตำแหน่งกล้อง">
        <section className="panel studio-info" aria-labelledby="pose-title">
          <span className="tile tile-mint"><ScanLine size={17} aria-hidden="true" /></span>
          <div>
            <h2 id="pose-title">สถานะการตรวจจับ</h2>
            <p role="status">{message}</p>
            <p className="studio-score-note">
              <span>จำนวนครั้งและคะแนน</span>
              <strong>รอกำหนดท่าและเกณฑ์</strong>
            </p>
          </div>
        </section>
        <section className="panel studio-info" aria-labelledby="framing-title">
          <span className="tile"><Focus size={17} aria-hidden="true" /></span>
          <div>
            <h2 id="framing-title">จัดตำแหน่งกล้อง</h2>
            <p>วางกล้องให้มั่นคง ใช้พื้นที่ที่มีแสงพอและให้เห็นร่างกายเต็มกรอบ</p>
          </div>
        </section>
        <p className="privacy-note"><ShieldCheck size={17} />ภาพจากกล้องประมวลผลบนอุปกรณ์ของคุณ</p>
      </aside>
    </div>
  </>
}
