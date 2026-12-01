import { Check, Droplets, Leaf, Pencil, Sprout } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { supabase } from '../../lib/supabase'
import { checkInWeekdays, dailyExpLimit, expPerCare, getCheckInProgress, getPlantGrowth } from './garden-growth'
import { ShareOfficeReset } from './share-office-reset'

export type Garden = {
  fertilizer: number
  water: number
  exp: number
  plant_name: string | null
  watered_today: number
  fertilized_today: number
  sets_rewarded_today: number
  week_day: number
  weekly_claims: number[]
  checked_in_today: boolean
  today: string
}

type Action = 'read' | 'check-in' | 'fertilizer' | 'water'
type GardenAction = Action | 'rename'
type CareEffect = { kind: 'fertilizer' | 'water'; id: number; fromExp: number; toExp: number }

async function gardenRequest(action: Action, garden: Garden | null, signal?: AbortSignal) {
  if (!supabase) throw new Error('Garden is unavailable')
  const request = action === 'check-in' && garden
    ? supabase.rpc('office_garden_exp_check_in', { p_expected_date: garden.today })
    : (action === 'fertilizer' || action === 'water') && garden
      ? supabase.rpc('office_garden_exp_apply', {
        p_resource: action, p_expected_exp: garden.exp, p_expected_date: garden.today,
      })
      : supabase.rpc('office_garden_exp_state')
  const response = await (signal ? request.abortSignal(signal) : request)
  if (response.error || !Array.isArray(response.data?.weekly_claims)
    || !Number.isInteger(response.data.week_day) || response.data.week_day < 1 || response.data.week_day > 7) {
    throw new Error('Garden request failed')
  }
  return response.data as Garden
}

function gardenGrowth(garden: Garden | null) {
  return getPlantGrowth(garden?.exp ?? 0)
}

function GardenGrowthBar({ exp, effect }: { exp: number; effect: CareEffect | null }) {
  const growth = getPlantGrowth(exp)
  const animation = effect?.toExp === exp ? effect : null
  const previous = animation ? getPlantGrowth(animation.fromExp) : growth
  const value = growth.progress / growth.goal
  const start = previous.progress / previous.goal
  const levelsUp = growth.level > previous.level && growth.remaining > 0

  return <span className="garden-exp-track" role="progressbar" aria-label="การเติบโตของต้นไม้"
    aria-valuenow={Math.round(value * 100)} aria-valuetext={growth.remaining
      ? `${exp} EXP · อีก ${growth.remaining} EXP ถึงเลเวลถัดไป` : `${exp} EXP · เติบโตเต็มที่`}>
    <span key={animation?.id ?? 'steady'} className="garden-exp-fill" aria-hidden="true"
      data-animation={animation && (start !== value || levelsUp) ? (levelsUp ? 'level-up' : 'fill') : undefined}
      style={{ '--exp-start': start, '--exp-target': value } as CSSProperties} />
  </span>
}

function GardenPlant({ level, effect }: { level: number; effect?: CareEffect | null }) {
  const scale = 0.42 + 0.95 * (1 - Math.exp(-(level - 1) / 4))
  return <div className="garden-plant" aria-hidden="true" style={{ '--plant-scale': scale } as CSSProperties}>
    <div className="garden-shoot" data-seed={level === 1 || undefined}>
      <i className="garden-leaf garden-leaf-left" /><i className="garden-leaf garden-leaf-right" />
      {level >= 2 && <i className="garden-leaf garden-leaf-top" />}
      {level >= 4 && <i className="garden-flower" />}
    </div>
    <div className="garden-pot" />
    {effect && <div key={effect.id} className="garden-care-effect" data-resource={effect.kind}>
      <i /><i /><i />
    </div>}
  </div>
}

function GardenCheckInProgress({ garden }: { garden: Garden }) {
  const { days, totalDays, received, remaining } = getCheckInProgress(garden.week_day, garden.weekly_claims)
  return <div className="garden-check-in-progress">
    <strong>เช็กอินแล้ว {days}/{totalDays} วัน</strong>
    <progress aria-label="ความคืบหน้าการเช็กอิน" value={days} max={totalDays} />
    <div className="garden-check-in-totals">
      <span>รับแล้ว <strong>{received} ถัง</strong></span>
      <span>เหลือ <strong>{remaining} ถัง</strong></span>
    </div>
  </div>
}

function GardenCheckInCalendar({ garden }: { garden: Garden }) {
  return <ol className="garden-cycle" aria-label="รางวัลเช็กอินวันจันทร์ถึงวันอาทิตย์">
    {checkInWeekdays.map(([name, short], index) => {
      const day = index + 1
      const claim = garden.weekly_claims.includes(day)
      const missed = !claim && day < garden.week_day
      return <li key={name} data-claimed={Boolean(claim) || undefined} data-missed={missed || undefined}
        aria-current={day === garden.week_day ? 'date' : undefined}
        aria-label={`วัน${name} น้ำ 1 ถัง${claim ? ' รับแล้ว' : missed ? ' พลาดแล้ว' : ''}`}>
        <span>{short}</span>
        <strong>{claim && <Check size={12} aria-hidden="true" />}{missed ? '—' : '1'}</strong>
      </li>
    })}
  </ol>
}

export function useGardenCheckIn() {
  const [garden, setGarden] = useState<Garden | null | undefined>()
  const [readAttempt, setReadAttempt] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    void gardenRequest('read', null, controller.signal).then((next) => {
      if (active) setGarden(next)
    }).catch(() => {
      if (active) setGarden(null)
    }).finally(() => {
      window.clearTimeout(timeout)
    })
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [readAttempt])

  async function checkIn() {
    if (pending || garden === undefined) return
    if (garden === null) {
      setGarden(undefined)
      setReadAttempt((attempt) => attempt + 1)
      return
    }
    setPending(true)
    setError('')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    try {
      const next = await gardenRequest('check-in', garden, controller.signal)
      setGarden(next)
      if (next.checked_in_today) setMessage('เช็กอินวันนี้แล้ว รับน้ำ 1 ถังในสวนของคุณ')
      else setError('เริ่มวันใหม่แล้ว กดเช็กอินเพื่อรับน้ำของวันนี้')
    } catch {
      setError('เช็กอินไม่สำเร็จ กรุณาลองอีกครั้ง')
    } finally {
      window.clearTimeout(timeout)
      setPending(false)
    }
  }

  const checkedIn = garden?.checked_in_today === true
  const dialog = !checkedIn && <ConfirmDialog role="dialog" title="เช็กอินรับน้ำวันนี้"
    description={garden ? `วัน${checkInWeekdays[garden.week_day - 1][0]} · วันที่ ${garden.week_day}/7 · รับน้ำ 1 ถัง`
      : 'ระบบตรวจสอบการเช็กอินประจำวันก่อนเข้าใช้งาน'}
    confirmLabel={garden ? 'เช็กอินรับน้ำ 1 ถัง' : 'ลองอีกครั้ง'}
    pendingLabel={garden === undefined ? 'กำลังตรวจสอบ' : 'กำลังเช็กอิน'}
    pending={pending || garden === undefined}
    error={garden === null ? 'ตรวจสอบการเช็กอินไม่สำเร็จ กรุณาลองอีกครั้ง' : error}
    onConfirm={() => void checkIn()}>
    {garden && <>
      <GardenCheckInProgress garden={garden} />
      <GardenCheckInCalendar garden={garden} />
    </>}
  </ConfirmDialog>
  return { garden, setGarden, message, dialog, checkedIn }
}

export function OfficeGardenShortcut({ garden, message }: { garden: Garden | null | undefined; message: string }) {
  const { level } = gardenGrowth(garden ?? null)
  return <>
    <Link className="garden-shortcut" to="/garden" aria-label="เปิดสวนของคุณ" title="สวนของคุณ">
      <GardenPlant level={level} />
    </Link>
    {message && <p className="sr-only" role="status">{message}</p>}
  </>
}

export function OfficeGarden({ onGardenChange }: { onGardenChange: (garden: Garden) => void }) {
  const [garden, setGarden] = useState<Garden | null>(null)
  const [pending, setPending] = useState<GardenAction | null>(null)
  const [failed, setFailed] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [careEffect, setCareEffect] = useState<CareEffect | null>(null)
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [nameError, setNameError] = useState('')
  const renameButton = useRef<HTMLButtonElement>(null)
  const restoreNameFocus = useRef(false)
  const requestInFlight = useRef(false)

  useEffect(() => {
    if (nameDraft !== null || !restoreNameFocus.current) return
    restoreNameFocus.current = false
    renameButton.current?.focus({ preventScroll: true })
  }, [nameDraft])

  async function saveName() {
    if (requestInFlight.current || nameDraft === null || !supabase) return
    const name = nameDraft.trim()
    if (!name) {
      setNameError('กรุณากรอกชื่อต้นไม้')
      return
    }
    requestInFlight.current = true
    setPending('rename')
    setNameError('')
    try {
      const { data, error } = await supabase.rpc('office_garden_rename_plant', { p_name: name })
      if (error || data?.plant_name !== name) throw error ?? new Error('Unexpected plant name')
      setGarden(data as Garden)
      onGardenChange(data as Garden)
      setNameDraft(null)
    } catch {
      setNameError('บันทึกชื่อต้นไม้ไม่สำเร็จ กรุณาลองอีกครั้ง')
    } finally {
      requestInFlight.current = false
      setPending(null)
    }
  }

  const run = useCallback(async (action: Action, previous: Garden | null = null) => {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setPending(action)
    setFailed(false)
    if (action !== 'read') setFeedback('')
    try {
      const next = await gardenRequest(action, previous)
      setGarden(next)
      onGardenChange(next)
      if (previous && action === 'check-in') {
        if (next.today !== previous.today) setFeedback('เริ่มวันใหม่แล้ว กดเช็กอินเพื่อรับน้ำได้เลย')
        else if (next.checked_in_today) setFeedback('เช็กอินวันนี้แล้ว')
      }
      if (previous && (action === 'fertilizer' || action === 'water')) {
        const difference = next.exp - previous.exp
        const level = gardenGrowth(next).level
        if (difference > 0) {
          setCareEffect((previousEffect) => ({
            kind: action, id: (previousEffect?.id ?? 0) + 1, fromExp: previous.exp, toExp: next.exp,
          }))
        }
        setFeedback(difference <= 0 ? 'ข้อมูลสวนเปลี่ยนแล้ว กรุณาตรวจยอดอีกครั้ง'
          : level > gardenGrowth(previous).level ? `ได้รับ ${difference} EXP · ต้นไม้โตขึ้นเป็นเลเวล ${level} แล้ว`
          : `ได้รับ ${difference} EXP`)
      }
    } catch {
      setFailed(true)
    } finally {
      requestInFlight.current = false
      setPending(null)
    }
  }, [onGardenChange])

  useEffect(() => {
    void run('read')
    const refresh = () => void run('read')
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [run])

  const today = garden?.today
  useEffect(() => {
    if (!today) return
    const dayEnd = Date.parse(`${today}T00:00:00+07:00`) + 86_400_000
    const timer = window.setTimeout(() => void run('read'), Math.max(0, dayEnd - Date.now()) + 1000)
    return () => window.clearTimeout(timer)
  }, [run, today])

  const growth = gardenGrowth(garden)
  const todayExp = garden ? (garden.watered_today + garden.fertilized_today) * expPerCare : 0
  return <section className="office-garden" aria-labelledby="office-garden-title">
    <div className="panel garden-scene">
      <div className="garden-heading">
        <Sprout size={22} aria-hidden="true" />
        <h2 id="office-garden-title">สวนของคุณ</h2>
      </div>
      <GardenPlant level={growth.level} effect={careEffect} />
      {garden && (nameDraft === null ? <div className="garden-plant-name">
        {garden.plant_name && <strong>{garden.plant_name}</strong>}
        <Button ref={renameButton} variant="ghost" className={garden.plant_name ? 'garden-name-edit' : undefined}
          aria-label={garden.plant_name ? 'แก้ไขชื่อ' : undefined} title={garden.plant_name ? 'แก้ไขชื่อ' : undefined} onClick={() => {
          restoreNameFocus.current = true
          setNameError('')
          setNameDraft(garden.plant_name ?? '')
        }}><Pencil size={15} aria-hidden="true" />{!garden.plant_name && 'ตั้งชื่อต้นไม้'}</Button>
      </div> : <form className="garden-name-form" onSubmit={(event) => {
        event.preventDefault()
        void saveName()
      }}>
        <label htmlFor="garden-plant-name">ชื่อต้นไม้</label>
        <input id="garden-plant-name" value={nameDraft} maxLength={40} required autoFocus
          disabled={pending === 'rename'} onChange={(event) => setNameDraft(event.target.value)} />
        {nameError && <p role="alert">{nameError}</p>}
        <div>
          <Button variant="ghost" disabled={pending === 'rename'} onClick={() => setNameDraft(null)}>ยกเลิก</Button>
          <Button type="submit" disabled={pending !== null}>{pending === 'rename' ? 'กำลังบันทึก' : 'บันทึกชื่อ'}</Button>
        </div>
      </form>)}
      <div className="garden-growth">
        <div><strong>เลเวล {growth.level} · {growth.name}</strong><span>{garden?.exp ?? 0} EXP</span></div>
        <GardenGrowthBar exp={garden?.exp ?? 0} effect={careEffect} />
        {garden && <p className="garden-growth-needs">
          {growth.remaining ? `อีก ${growth.remaining} EXP ถึงเลเวลถัดไป` : 'ต้นไม้เติบโตเต็มที่แล้ว'}
        </p>}
      </div>
    </div>
    <section className="panel garden-controls" aria-label="เช็กอินและดูแลต้นไม้" aria-busy={pending !== null}>
      {failed && <div className="garden-error">
        <p role="alert">ติดต่อสวนไม่สำเร็จ</p>
        <Button variant="outline" onClick={() => void run('read')}>โหลดอีกครั้ง</Button>
      </div>}
      {!garden ? (!failed && <p role="status">กำลังโหลดสวนของคุณ</p>) : <>
        <dl className="garden-balances">
          <div><dt><Leaf size={16} aria-hidden="true" />ปุ๋ย</dt><dd>{garden.fertilizer} <small>ถุง</small></dd></div>
          <div><dt><Droplets size={16} aria-hidden="true" />น้ำ</dt><dd>{garden.water} <small>ถัง</small></dd></div>
        </dl>
        <h3>เช็กอินวันจันทร์–อาทิตย์</h3>
        <GardenCheckInProgress garden={garden} />
        <GardenCheckInCalendar garden={garden} />
        <Button variant="outline" disabled={garden.checked_in_today || pending !== null}
          onClick={() => void run('check-in', garden)}>
          {garden.checked_in_today ? 'เช็กอินวันนี้แล้ว' : 'เช็กอินรับน้ำ 1 ถัง'}
        </Button>
        <div className="garden-care">
          <p>วันนี้ได้รับ {todayExp}/{dailyExpLimit} EXP · รับปุ๋ยจากการฝึกแล้ว {garden.sets_rewarded_today}/2 เซ็ต</p>
          <div className="garden-care-options">
            <div className="garden-care-option">
              <strong>ใส่ปุ๋ยต้นไม้</strong>
              <p>ฝึกครบ 5 ท่าในแต่ละเซ็ต รับปุ๋ย 1 ถุง</p>
              <Button disabled={!garden.fertilizer || garden.fertilized_today >= 2 || pending !== null}
                onClick={() => void run('fertilizer', garden)}>
                <Leaf size={17} aria-hidden="true" />ใส่ปุ๋ย 1 ถุง
              </Button>
              <p>+{expPerCare} EXP · ใช้แล้ว {garden.fertilized_today}/2 ถุง</p>
            </div>
            <div className="garden-care-option">
              <strong>รดน้ำต้นไม้</strong>
              <p>เช็กอินประจำวัน รับน้ำ 1 ถัง</p>
              <Button variant="outline" disabled={!garden.water || garden.watered_today >= 1 || pending !== null}
                onClick={() => void run('water', garden)}>
                <Droplets size={17} aria-hidden="true" />รดน้ำ 1 ถัง
              </Button>
              <p>+{expPerCare} EXP · ใช้แล้ว {garden.watered_today}/1 ถัง</p>
            </div>
          </div>
        </div>
        {feedback && <p className="garden-feedback" role="status">{feedback}</p>}
        <ShareOfficeReset />
      </>}
    </section>
  </section>
}
