import { Check, Droplets, Leaf, Sprout } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { supabase } from '../../lib/supabase'
import { checkInWeekdays, fertilizerRewards, getCheckInProgress, getPlantGrowth, workoutWaterReward, type WeeklyClaim } from './garden-growth'
import { ShareOfficeReset } from './share-office-reset'

export type Garden = {
  fertilizer: number
  water: number
  care_count: number
  applied_fertilizer?: number
  applied_water?: number
  week_day: number
  weekly_claims: WeeklyClaim[]
  checked_in_today: boolean
  today: string
}

type Action = 'read' | 'check-in' | 'fertilizer' | 'water'
type CareEffect = { kind: 'fertilizer' | 'water'; id: number }

async function gardenRequest(action: Action, garden: Garden | null, amount = 0, signal?: AbortSignal) {
  if (!supabase) throw new Error('Garden is unavailable')
  const request = action === 'check-in' && garden
    ? supabase.rpc('office_garden_check_in', { p_expected_date: garden.today })
    : (action === 'fertilizer' || action === 'water') && garden
      ? supabase.rpc('office_garden_apply', {
        p_resource: action,
        p_amount: amount,
        p_expected_applied: (action === 'fertilizer' ? garden.applied_fertilizer : garden.applied_water) ?? 0,
      })
      : supabase.rpc('office_garden_state')
  const response = await (signal ? request.abortSignal(signal) : request)
  if (response.error || !Array.isArray(response.data?.weekly_claims)
    || !Number.isInteger(response.data.week_day) || response.data.week_day < 1 || response.data.week_day > 7) {
    throw new Error('Garden request failed')
  }
  return response.data as Garden
}

function gardenGrowth(garden: Garden | null) {
  return getPlantGrowth(garden?.care_count ?? 0, garden?.applied_fertilizer, garden?.applied_water)
}

function growthPercent({ progress, goal }: ReturnType<typeof getPlantGrowth>) {
  return Math.floor(progress / goal * 10_000 + 1e-8) / 100
}

function GardenPlant({ level, effect }: { level: number; effect?: CareEffect | null }) {
  const scale = 0.42 + 0.95 * (1 - Math.exp(-(level - 1) / 4))
  return <div className="garden-plant" aria-hidden="true" style={{ '--plant-scale': scale } as CSSProperties}>
    <div className="garden-shoot">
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
      <span>รับแล้ว <strong>{received} แต้ม</strong></span>
      <span>เหลือ <strong>{remaining} แต้ม</strong></span>
    </div>
  </div>
}

function GardenCheckInCalendar({ garden }: { garden: Garden }) {
  return <ol className="garden-cycle" aria-label="รางวัลเช็กอินวันจันทร์ถึงวันอาทิตย์">
    {checkInWeekdays.map(([name, short], index) => {
      const day = index + 1
      const claim = garden.weekly_claims.find((entry) => entry.day === day)
      const missed = !claim && day < garden.week_day
      const reward = claim?.reward ?? fertilizerRewards[index]
      return <li key={name} data-claimed={Boolean(claim) || undefined} data-missed={missed || undefined}
        aria-current={day === garden.week_day ? 'date' : undefined}
        aria-label={`วัน${name} ${reward} แต้ม${claim ? ' รับแล้ว' : missed ? ' พลาดแล้ว' : ''}`}>
        <span>{short}</span>
        <strong>{claim && <Check size={12} aria-hidden="true" />}{missed ? '—' : reward}</strong>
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
    void gardenRequest('read', null, 0, controller.signal).then((next) => {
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
      const next = await gardenRequest('check-in', garden, 0, controller.signal)
      setGarden(next)
      if (next.checked_in_today) setMessage('เช็กอินวันนี้แล้ว ปุ๋ยอยู่ในสวนของคุณ')
      else setError('เริ่มวันใหม่แล้ว กดเช็กอินเพื่อรับปุ๋ยของวันนี้')
    } catch {
      setError('เช็กอินไม่สำเร็จ กรุณาลองอีกครั้ง')
    } finally {
      window.clearTimeout(timeout)
      setPending(false)
    }
  }

  const checkedIn = garden?.checked_in_today === true
  const reward = fertilizerRewards[(garden?.week_day ?? 1) - 1]
  const dialog = !checkedIn && <ConfirmDialog role="dialog" title="เช็กอินรับปุ๋ยวันนี้"
    description={garden ? `วัน${checkInWeekdays[garden.week_day - 1][0]} · วันที่ ${garden.week_day}/7 · รับปุ๋ย ${reward} แต้ม`
      : 'ระบบตรวจสอบการรับปุ๋ยประจำวันก่อนเข้าใช้งาน'}
    confirmLabel={garden ? `เช็กอินรับ +${reward} แต้ม` : 'ลองอีกครั้ง'}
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
  const [pending, setPending] = useState<Action | null>(null)
  const [failed, setFailed] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [fertilizerInput, setFertilizerInput] = useState<string | null>(null)
  const [careEffect, setCareEffect] = useState<CareEffect | null>(null)
  const requestInFlight = useRef(false)

  const run = useCallback(async (action: Action, previous: Garden | null = null, amount = 0) => {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setPending(action)
    setFailed(false)
    if (action !== 'read') setFeedback('')
    try {
      const next = await gardenRequest(action, previous, amount)
      setGarden(next)
      onGardenChange(next)
      if (previous && action === 'check-in') {
        if (next.today !== previous.today) setFeedback('เริ่มวันใหม่แล้ว กดเช็กอินเพื่อรับปุ๋ยได้เลย')
        else if (next.checked_in_today) setFeedback('เช็กอินวันนี้แล้ว')
      }
      if (previous && (action === 'fertilizer' || action === 'water')) {
        const isFertilizer = action === 'fertilizer'
        const applied = isFertilizer ? 'applied_fertilizer' : 'applied_water'
        const difference = (next[applied] ?? 0) - (previous[applied] ?? 0)
        const level = gardenGrowth(next).level
        if (difference > 0) {
          setCareEffect((previousEffect) => ({ kind: action, id: (previousEffect?.id ?? 0) + 1 }))
          if (isFertilizer) setFertilizerInput(null)
        }
        setFeedback(difference <= 0 ? 'ยอดแต้มเปลี่ยนแล้ว กรุณาตรวจจำนวนอีกครั้ง'
          : level > gardenGrowth(previous).level ? `ต้นไม้โตขึ้นเป็นเลเวล ${level} แล้ว`
          : `${isFertilizer ? 'ใส่ปุ๋ย' : 'รดน้ำ'}แล้ว ${difference} แต้ม`)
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
  const nextReward = fertilizerRewards[(garden?.week_day ?? 1) - 1]
  const fertilizerValue = fertilizerInput ?? (garden?.fertilizer ? String(garden.fertilizer) : '')
  const fertilizerAmount = Number(fertilizerValue)
  const canApplyFertilizer = garden && Number.isInteger(fertilizerAmount) && fertilizerAmount > 0 && fertilizerAmount <= garden.fertilizer
  return <section className="office-garden" aria-labelledby="office-garden-title">
    <div className="panel garden-scene">
      <div className="garden-heading">
        <Sprout size={22} aria-hidden="true" />
        <h2 id="office-garden-title">สวนของคุณ</h2>
      </div>
      <GardenPlant level={growth.level} effect={careEffect} />
      <div className="garden-growth">
        <div><strong>เลเวล {growth.level}</strong><span>{growthPercent(growth)}% ถึงเลเวลถัดไป</span></div>
        <progress aria-label="การเติบโตของต้นไม้" value={growth.progress} max={growth.goal} />
        {garden && <p className="garden-growth-needs">
          {growth.fertilizerNeeded ? `ปุ๋ยอีก ${growth.fertilizerNeeded} แต้ม` : 'ปุ๋ยครบแล้ว'}
          {' · '}
          {growth.waterNeeded ? `น้ำอีก ${growth.waterNeeded} แต้ม` : 'น้ำครบแล้ว'}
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
          <div><dt><Leaf size={16} aria-hidden="true" />ปุ๋ย</dt><dd>{garden.fertilizer} <small>แต้ม</small></dd></div>
          <div><dt><Droplets size={16} aria-hidden="true" />น้ำ</dt><dd>{garden.water} <small>แต้ม</small></dd></div>
        </dl>
        <h3>เช็กอินวันจันทร์–อาทิตย์</h3>
        <GardenCheckInProgress garden={garden} />
        <GardenCheckInCalendar garden={garden} />
        <Button variant="outline" disabled={garden.checked_in_today || pending !== null}
          onClick={() => void run('check-in', garden)}>
          {garden.checked_in_today ? 'เช็กอินวันนี้แล้ว' : `เช็กอินรับปุ๋ย +${nextReward}`}
        </Button>
        <div className="garden-care">
          <p>ปุ๋ยและน้ำเติมหลอดอย่างละครึ่ง เมื่อทั้งสองอย่างครบตามเป้าจึงขึ้นเลเวล แต้มส่วนเกินเก็บไว้ใช้ในเลเวลถัดไป</p>
          <div className="garden-care-options">
            <form className="garden-care-option" onSubmit={(event) => {
              event.preventDefault()
              if (canApplyFertilizer) void run('fertilizer', garden, fertilizerAmount)
            }}>
              <label htmlFor="garden-fertilizer-amount">จำนวนปุ๋ยที่ต้องการใส่</label>
              <div className="garden-amount">
                <input id="garden-fertilizer-amount" type="number" inputMode="numeric" min={1}
                  max={Math.max(1, garden.fertilizer)} step={1} placeholder="0"
                  disabled={!garden.fertilizer || pending !== null} value={fertilizerValue}
                  onChange={(event) => setFertilizerInput(event.target.value)} />
                <Button variant="ghost" disabled={!garden.fertilizer || pending !== null}
                  onClick={() => setFertilizerInput(null)}>ใช้ทั้งหมด</Button>
              </div>
              <Button type="submit" disabled={!canApplyFertilizer || pending !== null}>
                <Leaf size={17} aria-hidden="true" />ใส่ปุ๋ย
              </Button>
              <p>ใส่สะสม {garden.applied_fertilizer ?? 0} แต้ม</p>
            </form>
            <div className="garden-care-option">
              <strong>รดน้ำต้นไม้</strong>
              <p>ฝึกเสร็จและบันทึกเพื่อรับน้ำ {workoutWaterReward} แต้ม</p>
              <Button variant="outline" disabled={!garden.water || pending !== null}
                onClick={() => void run('water', garden, garden.water)}>
                <Droplets size={17} aria-hidden="true" />รดน้ำทั้งหมด
              </Button>
              <p>รดสะสม {garden.applied_water ?? 0} แต้ม</p>
            </div>
          </div>
        </div>
        {feedback && <p className="garden-feedback" role="status">{feedback}</p>}
        <ShareOfficeReset />
      </>}
    </section>
  </section>
}
