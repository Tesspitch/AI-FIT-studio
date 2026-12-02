import { describe, expect, it } from 'vitest'
import { createManeevejTracker, maneevejExercises, measureManeevej, updateManeevej, type ManeevejFrame } from './maneevej'
import { measureRoundQuality, qualityScore } from './maneevej-scoring'
import { createManeevejFilter } from './maneevej-filter'
import { createManeevejFeedback } from './maneevej-feedback'

function frame(elevation: number, flexion: number, height: number, forward: number, spread: number,
  direction = 0): ManeevejFrame {
  const arm = { elevation, flexion, height, forward, direction }
  return { left: arm, right: arm, spread, headHeight: 0.56 }
}

const rest = frame(12, 10, -1, 0, 0.95)
const overhead = frame(161, 15, 0.95, 0.18, 0.35)
const openHigh = frame(120, 20, 0.65, 0, 1.6)
const chest = frame(35, 95, -0.25, 0.4, 0.32)
const shoulder = frame(80, 85, 0.05, 0.36, 0.65)
const push = frame(88, 15, 0, 0.96, 0.72)
const open = frame(89, 18, 0, 0.03, 2.6)
const drawBack = frame(78, 95, 0, 0.21, 1.5)
const armCircle = (degrees: number, forward: number, side: 'left' | 'right'): ManeevejFrame => ({
  ...rest, [side]: { elevation: Math.abs(degrees), flexion: 15, height: 0, forward, direction: degrees },
})

const movements: ManeevejFrame[][] = [
  [chest, rest, overhead, openHigh, rest],
  [shoulder, push, open, drawBack, shoulder],
  [chest, overhead, openHigh, rest],
  [rest, armCircle(75, 0.8, 'right'), armCircle(158, 0.2, 'right'), armCircle(-83, -0.4, 'right'), rest],
  [rest, overhead, frame(78, 90, 0.05, 0.35, 1.45), push],
]

describe('Maneevej tracking', () => {
  it('reports a sustained wrist-height error and clears it when the camera loses confidence', () => {
    const tracker = createManeevejTracker()
    const feedback = createManeevejFeedback()
    const lowHands = frame(155, 20, 0.35, 0.18, 0.35)
    const sample = (pose: ManeevejFrame | null, time: number) =>
      feedback(updateManeevej('sawasdee', tracker, pose, time), time)
    sample(chest, 0)
    expect(sample(chest, 100)?.status).toBe('passed')
    sample(rest, 130)
    sample(rest, 230)
    for (let time = 260; time < 2080; time += 100) sample(rest, time)
    for (let time = 2080; time < 2680; time += 100) expect(sample(lowHands, time)?.status).toBe('working')
    expect(sample(lowHands, 2680)).toMatchObject({ status: 'adjust', stage: 2, message: 'ลองยกมือให้สูงขึ้น' })
    expect(sample(null, 2720)?.status).toBe('recovering')
    expect(sample(null, 2920)?.status).toBe('missing')
  })

  it('withholds head-height advice when the head landmark is estimated', () => {
    const tracker = createManeevejTracker()
    for (const [pose, time] of [[chest, 0], [chest, 100], [rest, 130], [rest, 230]] as const) {
      updateManeevej('sawasdee', tracker, pose, time)
    }
    const lowHands = { ...frame(155, 20, 0.35, 0.18, 0.35), headVisible: false }
    expect(updateManeevej('sawasdee', tracker, lowHands, 260)).toMatchObject({ stage: 2, hint: null })
  })

  it.each(maneevejExercises.map((exercise, index) => [exercise.id, movements[index]] as const))(
    'counts a complete ordered sequence once for %s', (id, sequence) => {
      const tracker = createManeevejTracker()
      let time = 0
      for (const pose of [...sequence, sequence.at(-1)!]) {
        updateManeevej(id, tracker, pose, time)
        updateManeevej(id, tracker, pose, time + 110)
        time += 150
      }
      expect(tracker.reps).toBe(1)
      const exercise = maneevejExercises.find((exercise) => exercise.id === id)!
      expect(measureRoundQuality(exercise, tracker.bestPhases).sequence).toBe(100)
    },
  )

  it('distinguishes two completed rounds by motion and symmetry', () => {
    const exercise = maneevejExercises[0]
    function assess(sequence: ManeevejFrame[]) {
      const tracker = createManeevejTracker()
      sequence.forEach((frame, index) => {
        updateManeevej(exercise.id, tracker, frame, index * 150)
        updateManeevej(exercise.id, tracker, frame, index * 150 + 110)
      })
      return measureRoundQuality(exercise, tracker.bestPhases)
    }
    const ideal = assess([chest, rest, overhead, openHigh, rest])
    const shallow = frame(134, 35, 0.55, 0.18, 0.35)
    shallow.right = overhead.right
    const imperfect = assess([chest, rest, shallow, openHigh, rest])
    expect(imperfect.sequence).toBe(100)
    expect(imperfect.motion).toBeLessThan(ideal.motion)
    expect(imperfect.control).toBeLessThan(ideal.control)
    expect(qualityScore(imperfect)).toBeLessThan(qualityScore(ideal))
    const partial = assess([chest, rest, overhead])
    expect(partial).toMatchObject({ sequence: 50, nextStep: 3 })
    expect(qualityScore(partial)).toBeGreaterThan(0)
  })

  it.each(maneevejExercises.map((exercise, index) => [exercise, movements[index]] as const))(
    'keeps the ordered score through jitter and a brief dropout for $id', (exercise, sequence) => {
      const tracker = createManeevejTracker()
      const filter = createManeevejFilter()
      let time = 0
      for (const [stage, pose] of sequence.entries()) {
        for (let sample = 0; sample < 12; sample++) {
          const noise = sample % 2 ? 2.2 : -2.2
          const perturb = (arm: ManeevejFrame['left']) => arm && { ...arm, elevation: arm.elevation + noise }
          const noisy = stage === 2 && sample === 7 ? null
            : { ...pose, left: perturb(pose.left), right: perturb(pose.right) }
          updateManeevej(exercise.id, tracker, filter(noisy, time), time)
          time += 33
        }
      }
      expect(tracker.reps).toBe(1)
      expect(measureRoundQuality(exercise, tracker.bestPhases).sequence).toBe(100)
      expect(qualityScore(measureRoundQuality(exercise, tracker.bestPhases))).toBeGreaterThan(90)
    },
  )

  it('attenuates stationary jitter and follows a deliberate arm raise', () => {
    const filter = createManeevejFilter()
    filter(rest, 0)
    const errors = Array.from({ length: 60 }, (_, index) => {
      const noise = index % 2 ? 3 : -3
      const raw = frame(12 + noise, 10, -1, 0, 0.95)
      return Math.abs(filter(raw, (index + 1) * 33)!.left!.elevation - 12)
    })
    const filteredRms = Math.sqrt(errors.reduce((sum, value) => sum + value * value, 0) / errors.length)
    expect(filteredRms).toBeLessThan(1.4)
    expect(filter(overhead, 61 * 33)!.left!.elevation).toBeGreaterThan(130)
  })

  it('filters direction across ±180° and clears smoothing when a pose is missing', () => {
    const filter = createManeevejFilter()
    filter(frame(176, 10, 1, 0, 0.95, 179), 0)
    const nearOverhead = filter(frame(176, 10, 1, 0, 0.95, -179), 33)
    expect(Math.abs(nearOverhead!.left!.direction)).toBeGreaterThan(175)
    expect(filter(null, 66)).toBeNull()
    expect(filter(rest, 99)).toEqual(rest)
  })

  it('preserves progress through a brief dropout without counting obscured time', () => {
    const id = maneevejExercises[0].id
    const tracker = createManeevejTracker()
    updateManeevej(id, tracker, chest, 0)
    updateManeevej(id, tracker, chest, 110)
    updateManeevej(id, tracker, null, 150)
    for (const [index, pose] of [rest, overhead, openHigh, rest].entries()) {
      updateManeevej(id, tracker, pose, 200 + index * 150)
      updateManeevej(id, tracker, pose, 310 + index * 150)
    }
    expect(tracker.reps).toBe(1)
    expect(tracker.visibleMs).toBe(670)
  })

  it('requires a fresh hold after an occlusion even when the phase is preserved', () => {
    const id = maneevejExercises[0].id
    const tracker = createManeevejTracker()
    updateManeevej(id, tracker, chest, 0)
    updateManeevej(id, tracker, chest, 100)
    updateManeevej(id, tracker, rest, 120)
    updateManeevej(id, tracker, null, 150)
    updateManeevej(id, tracker, rest, 215)
    expect(tracker.stage).toBe(1)
    updateManeevej(id, tracker, rest, 305)
    expect(tracker.stage).toBe(2)
  })

  it('resets a long gap and ignores duplicate timestamps', () => {
    const id = maneevejExercises[0].id
    const tracker = createManeevejTracker()
    updateManeevej(id, tracker, chest, 0)
    updateManeevej(id, tracker, chest, 100)
    updateManeevej(id, tracker, rest, 125)
    updateManeevej(id, tracker, null, 125)
    expect(tracker.tracking).toBe(true)
    updateManeevej(id, tracker, null, 340)
    expect(tracker.stage).toBe(0)
    expect(tracker.visibleMs).toBe(125)
  })

  it('does not allow the backstroke to start on an arm that was already raised', () => {
    const tracker = createManeevejTracker()
    const raised = armCircle(75, 0.8, 'right')
    for (const time of [0, 100, 130, 230]) updateManeevej('backstroke', tracker, raised, time)
    expect(tracker.stage).toBe(1)
    expect(tracker.side).toBeNull()
  })

  it('rejects a pose with missing landmarks', () => {
    expect(measureManeevej([], [])).toBeNull()
  })

  it('treats motion toward the camera as forward for a front-facing user', () => {
    const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }))
    const image = world.map(() => ({ x: 0.5, y: 0.5, visibility: 1 }))
    Object.assign(world[0], { y: -1.3, z: -0.16 })
    Object.assign(world[11], { x: 0.25, y: -1 })
    Object.assign(world[12], { x: -0.25, y: -1 })
    Object.assign(world[13], { x: 0.25, y: -1, z: -0.25 })
    Object.assign(world[14], { x: -0.25, y: -1, z: -0.25 })
    Object.assign(world[15], { x: 0.25, y: -1, z: -0.5 })
    Object.assign(world[16], { x: -0.25, y: -1, z: -0.5 })
    Object.assign(world[23], { x: 0.2 })
    Object.assign(world[24], { x: -0.2 })
    const pose = measureManeevej(image, world)
    expect(pose?.right?.forward).toBeCloseTo(1)
    expect(pose?.right?.elevation).toBeCloseTo(90)
    expect(pose?.right?.flexion).toBeCloseTo(0)
    expect(pose?.right?.direction).toBeCloseTo(90)
    expect(pose?.right?.planeDeviation).toBeCloseTo(0)
    const shifted = world.map(({ x, y, z }) => ({ x: 2 * x + 3, y: 2 * y - 5, z: 2 * z + 1 }))
    const shiftedPose = measureManeevej(image, shifted)
    expect(shiftedPose?.right?.forward).toBeCloseTo(pose!.right!.forward)
    expect(shiftedPose?.right?.elevation).toBeCloseTo(pose!.right!.elevation)
    image[15].visibility = 0.58
    const partiallyVisible = measureManeevej(image, world)
    expect(partiallyVisible?.left).toBeNull()
    expect(partiallyVisible?.right?.forward).toBeCloseTo(1)
  })
})
