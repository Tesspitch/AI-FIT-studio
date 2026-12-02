import { canDrawLandmark } from './quality'
import { measurePhaseQuality, phaseQualityValue, type PhaseQuality } from './maneevej-scoring'

export const maneevejSetUrl = '/studio?routine=maneevej'

export const maneevejExercises = [
  {
    id: 'sawasdee', name: 'ท่าสวัสดี', view: 'ด้านหน้า',
    steps: ['ประนมมือไว้หน้ากลางอก', 'เหยียดแขนลง', 'ยกมือเหนือศีรษะ', 'แยกมือออก', 'ลดแขนกลับข้างลำตัว'],
  },
  {
    id: 'mo-paeng', name: 'ท่าโม่แป้ง', view: 'เฉียงด้านหน้า',
    steps: ['งอศอก วางมือไว้ด้านหน้าใกล้ระดับไหล่', 'ดันมือไปด้านหน้า', 'กางแขนออก', 'งอศอกดึงกลับ', 'กลับสู่ท่าเริ่ม'],
  },
  {
    id: 'remove-shirt', name: 'ท่าถอดเสื้อ', view: 'เฉียงด้านหน้า',
    steps: ['งอศอกยกมือไว้หน้าลำตัว', 'ชูมือทั้งสองเหนือศีรษะ', 'แยกมือแล้ววาดแขนลง', 'ลดแขนกลับข้างลำตัว'],
  },
  {
    id: 'backstroke', name: 'ท่ากรรเชียง', view: 'ด้านข้างฝั่งแขนที่ฝึก',
    steps: ['ปล่อยแขนข้างที่ฝึกไว้ข้างลำตัว', 'ยกแขนไปด้านหน้า', 'วาดแขนผ่านเหนือศีรษะ', 'วาดแขนไปด้านหลัง', 'ลดแขนกลับข้างลำตัว'],
  },
  {
    id: 'release-energy', name: 'ท่าปล่อยพลัง', view: 'เฉียงด้านหน้า',
    steps: ['ปล่อยแขนไว้ข้างลำตัว', 'ยกมือเหนือศีรษะ', 'งอศอกลดมือมาที่ระดับไหล่', 'ดันมือทั้งสองไปด้านหน้า'],
  },
] as const

export type ManeevejExercise = (typeof maneevejExercises)[number]
type ExerciseId = ManeevejExercise['id']
type Side = 'left' | 'right'
type Point = { x: number; y: number; z: number }
type WorldPoint = Point & { visibility?: number; presence?: number }
type Arm = { elevation: number; flexion: number; height: number; forward: number; direction: number; planeDeviation?: number }
export type ManeevejFrame = { left: Arm | null; right: Arm | null; spread: number | null; headHeight: number; headVisible?: boolean }

const radiansToDegrees = 180 / Math.PI
const trackingConfidence = 0.65
const maxFrameGapMs = 250
const maxSampleIntervalMs = 150
const maxOcclusionMs = 180
const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
const length = (point: Point) => Math.hypot(point.x, point.y, point.z)
const angle = (a: Point, b: Point) => Math.atan2(length(cross(a, b)), dot(a, b)) * radiansToDegrees

function unit(point: Point) {
  const magnitude = length(point)
  return Number.isFinite(magnitude) && magnitude > 1e-6
    ? { x: point.x / magnitude, y: point.y / magnitude, z: point.z / magnitude } : null
}

export function measureManeevej(image: readonly Parameters<typeof canDrawLandmark>[0][], world: readonly WorldPoint[]): ManeevejFrame | null {
  const tracked = (index: number) => {
    const point = world[index]
    return point && canDrawLandmark(image[index], trackingConfidence)
      && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)
      && (point.visibility === undefined || point.visibility >= trackingConfidence)
      && (point.presence === undefined || point.presence >= trackingConfidence)
  }
  const [leftShoulder, rightShoulder, leftHip, rightHip] = [11, 12, 23, 24].map((index) => world[index])
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) return null
  const leftTorso = tracked(11) && tracked(23)
  const rightTorso = tracked(12) && tracked(24)
  if (!leftTorso && !rightTorso) return null
  const shoulders = midpoint(leftShoulder, rightShoulder)
  const up = unit(leftTorso && rightTorso ? subtract(shoulders, midpoint(leftHip, rightHip))
    : leftTorso ? subtract(leftShoulder, leftHip) : subtract(rightShoulder, rightHip))
  if (!up) return null
  const across = subtract(leftShoulder, rightShoulder)
  const forwardAxis = cross(across, up)
  const width = length(forwardAxis)
  const forward = unit(forwardAxis)
  if (!forward) return null
  const down = { x: -up.x, y: -up.y, z: -up.z }

  function measureArm(shoulder: number, elbow: number, wrist: number) {
    if (!tracked(elbow) || !tracked(wrist)) return null
    const upper = subtract(world[elbow], world[shoulder])
    const forearm = subtract(world[wrist], world[elbow])
    const upperUnit = unit(upper)
    if (!upperUnit || !unit(forearm)) return null
    const hand = subtract(world[wrist], world[shoulder])
    return {
      elevation: angle(upper, down),
      flexion: angle(upper, forearm),
      height: dot(hand, up!) / width,
      forward: dot(hand, forward!) / width,
      direction: Math.atan2(dot(upper, forward!), dot(upper, down)) * radiansToDegrees,
      planeDeviation: Math.acos(Math.min(1, Math.hypot(dot(upperUnit, forward!), dot(upperUnit, down)))) * radiansToDegrees,
    }
  }

  const left = leftTorso ? measureArm(11, 13, 15) : null
  const right = rightTorso ? measureArm(12, 14, 16) : null
  if (!left && !right) return null
  const estimatedHead = tracked(0) ? dot(subtract(world[0], shoulders), up) / width : NaN
  const headHeight = Number.isFinite(estimatedHead) ? estimatedHead : 0.56
  return { left, right, headHeight, headVisible: Number.isFinite(estimatedHead), spread: left && right ? length(subtract(world[15], world[16])) / width : null }
}

type PhaseMeasure = (left: Arm, right: Arm, spread: number, head: number) => number
type Criterion = {
  value: PhaseMeasure
  min: number
  max: number
  margin: number
  below: string
  above: string
  strictMax?: boolean
  needsHead?: boolean
}
type Phase = readonly Criterion[]

const up = 'ลองยกมือให้สูงขึ้น'
const down = 'ลองลดมือลงอีกเล็กน้อย'
const level = 'ลองให้มืออยู่ใกล้ระดับไหล่'
const bend = 'ลองงอศอกเพิ่มอีกเล็กน้อย'
const straighten = 'ลองเหยียดแขนเพิ่มอีกเล็กน้อย'
const closer = 'ลองนำมือเข้าหากัน'
const apart = 'ลองกางแขนออกอีกเล็กน้อย'
const forward = 'ลองยื่นมือไปด้านหน้าอีกเล็กน้อย'

function range(value: PhaseMeasure, min: number, max: number, margin: number, below: string, above = below): Criterion {
  return { value, min, max, margin, below, above }
}

function arms(metric: (arm: Arm, head: number) => number, min: number, max: number, margin: number,
  below: string, above = below): Phase {
  return [range((left, _, __, head) => metric(left, head), min, max, margin, below, above),
    range((_, right, __, head) => metric(right, head), min, max, margin, below, above)]
}

const elevation = (arm: Arm) => arm.elevation
const flexion = (arm: Arm) => arm.flexion
const height = (arm: Arm) => arm.height
const reach = (arm: Arm) => arm.forward
const separation: PhaseMeasure = (_, __, spread) => spread
const armsDown: Phase = [
  ...arms(elevation, -Infinity, 30, 25, down),
  ...arms(height, -Infinity, -0.35, 0.4, down).map((rule) => ({ ...rule, strictMax: true })),
]
const overhead: Phase = [
  ...arms(elevation, 130, Infinity, 30, up),
  ...arms(flexion, -Infinity, 40, 30, straighten),
  ...arms((arm, head) => arm.height - Math.max(0.48, head - 0.08), 0, Infinity, 0.4, up)
    .map((rule) => ({ ...rule, needsHead: true })),
]
const splitHigh: Phase = [
  range(separation, 1.35, Infinity, 0.6, apart),
  ...arms(elevation, 80, Infinity, 25, up), ...arms(height, 0.12, Infinity, 0.4, up),
]
const bentAtShoulder: Phase = [
  ...arms(flexion, 55, Infinity, 30, bend),
  ...arms(height, -0.45, 0.45, 0.4, level), ...arms(reach, 0.12, Infinity, 0.35, forward),
]
const push: Phase = [
  ...arms(flexion, -Infinity, 38, 30, straighten),
  ...arms(reach, 0.63, Infinity, 0.35, forward), ...arms(height, -0.45, 0.45, 0.4, level),
]
const rules: Record<Exclude<ExerciseId, 'backstroke'>, readonly Phase[]> = {
  sawasdee: [
    [range(separation, -Infinity, 0.58, 0.6, closer), ...arms(flexion, 55, Infinity, 30, bend),
      ...arms(height, -0.58, 0.25, 0.4, up, down), ...arms(reach, 0.12, Infinity, 0.35, forward)],
    [range(separation, -Infinity, 1, 0.6, closer), ...armsDown, ...arms(flexion, -Infinity, 35, 30, straighten)],
    overhead, splitHigh, armsDown,
  ],
  'mo-paeng': [
    bentAtShoulder, push,
    [range(separation, 1.65, Infinity, 0.6, apart), ...arms(flexion, -Infinity, 45, 30, straighten),
      ...arms(height, -0.45, 0.45, 0.4, level)],
    [range(separation, 1.05, Infinity, 0.6, apart), ...arms(flexion, 55, Infinity, 30, bend),
      ...arms(height, -0.5, 0.5, 0.4, level)],
    [{ ...range(separation, -Infinity, 1.05, 0.6, closer), strictMax: true }, ...bentAtShoulder],
  ],
  'remove-shirt': [
    [range(separation, -Infinity, 1.05, 0.6, closer), ...arms(flexion, 55, Infinity, 30, bend),
      ...arms(height, -0.55, 0.25, 0.4, up, down), ...arms(reach, 0.1, Infinity, 0.35, forward)],
    [range((left, right) => Math.abs(left.height - right.height), -Infinity, 0.35, 0.4,
      'ลองให้มือทั้งสองอยู่ระดับใกล้กัน'), ...overhead],
    splitHigh, armsDown,
  ],
  'release-energy': [
    armsDown, overhead,
    [...arms(flexion, 55, Infinity, 30, bend), ...arms(height, -0.4, 0.4, 0.4, level),
      ...arms(elevation, 55, Infinity, 25, up)],
    push,
  ],
}

const circleDown: Phase = [range(elevation, -Infinity, 28, 25, down)]
const circlePlane = range((arm) => arm.planeDeviation ?? 0, -Infinity, 35, 25, 'ลองวาดแขนให้อยู่ในแนวหน้าและหลัง')
const circleRules: readonly Phase[] = [
  circleDown,
  [range((arm) => arm.direction, 45, 135, 35, 'ลองวาดแขนไปด้านหน้า'), circlePlane],
  [range(elevation, 140, Infinity, 30, 'ลองวาดแขนให้สูงขึ้น')],
  [range((arm) => arm.direction, -135, -35, 35, 'ลองวาดแขนไปด้านหลัง'), circlePlane],
  circleDown,
]
const unavailable = { deviation: Infinity, hint: null }
function measurePhase(phase: Phase, left: Arm, right: Arm, spread: number, head: number, headVisible = true) {
  let deviation = 0
  let hint: string | null = null
  for (const rule of phase) {
    const value = rule.value(left, right, spread, head)
    if (!Number.isFinite(value)) return unavailable
    const below = value < rule.min
    const difference = below ? rule.min - value : rule.strictMax && value === rule.max ? Number.EPSILON : value - rule.max
    const relative = difference / rule.margin
    if (relative <= deviation) continue
    deviation = relative
    hint = rule.needsHead && !headVisible ? null : below ? rule.below : rule.above
  }
  return { deviation, hint }
}

function measureArmPhase(stage: number, arm: Arm | null) {
  return arm ? measurePhase(circleRules[stage], arm, arm, 0, 0) : unavailable
}

function measureBilateralPhase(id: Exclude<ExerciseId, 'backstroke'>, stage: number, pose: ManeevejFrame) {
  return measurePhase(rules[id][stage], pose.left!, pose.right!, pose.spread!, pose.headHeight, pose.headVisible)
}

export function createManeevejTracker() {
  return { stage: 0, reps: 0, left: 0, right: 0, stableSince: null as number | null,
    timestamp: null as number | null, side: null as Side | null, candidate: null as Side | null, tracking: false,
    lastVisibleAt: null as number | null, visibleMs: 0, readyLeft: false, readyRight: false,
    phases: [] as PhaseQuality[], bestPhases: [] as PhaseQuality[] }
}

export type ManeevejTracker = ReturnType<typeof createManeevejTracker>
export type PhaseObservation = {
  stage: number
  tracking: ReturnType<typeof maneevejTrackingStatus>
  hint: string | null
  passed?: number
  complete?: boolean
}

export function maneevejTrackingStatus(tracker: ManeevejTracker) {
  if (tracker.tracking) return 'tracking'
  if (tracker.lastVisibleAt !== null && tracker.timestamp !== null &&
    tracker.timestamp - tracker.lastVisibleAt <= maxOcclusionMs) return 'recovering'
  return 'missing'
}

export function updateManeevej(id: ExerciseId, tracker: ManeevejTracker, pose: ManeevejFrame | null, timestamp: number): PhaseObservation | undefined {
  if (!Number.isFinite(timestamp) || (tracker.timestamp !== null && timestamp <= tracker.timestamp)) return
  const isCircle = id === 'backstroke'
  const usable = Boolean(pose && (isCircle
    ? (tracker.side ? pose[tracker.side] : pose.left || pose.right)
    : pose.left && pose.right && pose.spread !== null))
  const gap = tracker.timestamp === null ? 0 : timestamp - tracker.timestamp
  const gapBetweenValidFrames = tracker.tracking ? gap > maxFrameGapMs
    : tracker.lastVisibleAt !== null && timestamp - tracker.lastVisibleAt > maxOcclusionMs
  if (gapBetweenValidFrames || (!usable && tracker.lastVisibleAt !== null && timestamp - tracker.lastVisibleAt > maxOcclusionMs)) {
    tracker.stage = 0
    tracker.side = null
    tracker.readyLeft = false
    tracker.readyRight = false
    tracker.phases = []
  }
  if (!usable || gapBetweenValidFrames || gap > maxSampleIntervalMs) {
    tracker.stableSince = null
    tracker.candidate = null
  }
  if (usable && tracker.tracking && !gapBetweenValidFrames && gap <= maxSampleIntervalMs) tracker.visibleMs += gap
  tracker.timestamp = timestamp
  tracker.tracking = usable
  if (!pose || !usable) return { stage: tracker.stage, tracking: maneevejTrackingStatus(tracker), hint: null }
  tracker.lastVisibleAt = timestamp

  function preserveBest() {
    if (tracker.phases.length > tracker.bestPhases.length ||
      (tracker.phases.length === tracker.bestPhases.length &&
        tracker.phases.reduce((sum, phase) => sum + phaseQualityValue(phase), 0) >
        tracker.bestPhases.reduce((sum, phase) => sum + phaseQualityValue(phase), 0))) {
      tracker.bestPhases = tracker.phases.slice()
    }
  }

  const previousStage = tracker.stage - 1
  const lastQuality = tracker.phases.at(-1)
  const arm = tracker.side && pose[tracker.side]
  const staysInPreviousStage = previousStage >= 0 && (isCircle
    ? (arm ? measureArmPhase(previousStage, arm).deviation === 0
      : measureArmPhase(previousStage, pose.left).deviation === 0 || measureArmPhase(previousStage, pose.right).deviation === 0)
    : measureBilateralPhase(id, previousStage, pose).deviation === 0)
  if (previousStage > 0 && lastQuality) {
    const refined = staysInPreviousStage ? measurePhaseQuality(id, previousStage, pose, tracker.side) : null
    if (refined && phaseQualityValue(refined) > phaseQualityValue(lastQuality)) {
      tracker.phases[tracker.phases.length - 1] = refined
      preserveBest()
    }
  }

  let side = tracker.side
  let phase: ReturnType<typeof measurePhase>
  const steps = isCircle ? circleRules.length : rules[id].length
  if (isCircle) {
    const left = measureArmPhase(tracker.stage, pose.left)
    const right = measureArmPhase(tracker.stage, pose.right)
    if (tracker.stage === 1 && !side) {
      side = left.deviation === 0 && tracker.readyLeft ? 'left' : right.deviation === 0 && tracker.readyRight ? 'right' : null
    }
    const eligibleLeft = tracker.stage === 1 && !tracker.readyLeft ? unavailable : left
    const eligibleRight = tracker.stage === 1 && !tracker.readyRight ? unavailable : right
    phase = side ? (side === 'left' ? left : right)
      : eligibleLeft.deviation <= eligibleRight.deviation ? eligibleLeft : eligibleRight
  } else {
    phase = measureBilateralPhase(id, tracker.stage, pose)
  }

  const matches = phase.deviation === 0
  const observation: PhaseObservation = {
    stage: tracker.stage, tracking: 'tracking',
    hint: !staysInPreviousStage && phase.deviation <= 1 ? phase.hint : null,
  }
  if (!matches || side !== tracker.candidate) tracker.stableSince = null
  tracker.candidate = side
  if (!matches) return observation
  tracker.stableSince ??= timestamp
  if (timestamp - tracker.stableSince < 90) return observation
  tracker.stableSince = null
  tracker.side = side
  if (isCircle && tracker.stage === 0) {
    tracker.readyLeft = measureArmPhase(0, pose.left).deviation === 0
    tracker.readyRight = measureArmPhase(0, pose.right).deviation === 0
  }
  const quality = measurePhaseQuality(id, tracker.stage, pose, side)
  if (quality) {
    tracker.phases.push(quality)
    preserveBest()
  }
  tracker.stage += 1
  const passed = { ...observation, stage: tracker.stage, passed: observation.stage }
  if (tracker.stage < steps) return passed
  tracker.reps += 1
  if (side) tracker[side] += 1
  tracker.stage = 0
  tracker.side = null
  tracker.candidate = null
  tracker.phases = []
  return { ...passed, complete: true }
}
