import type { ManeevejFrame } from './maneevej'

type Arm = NonNullable<ManeevejFrame['left']>
type TimedPose = { pose: ManeevejFrame; timestamp: number }

const resetAfterMs = 180
const slowResponseMs = 65
const fastResponseMs = 18
const angularDelta = (from: number, to: number) => ((to - from + 540) % 360) - 180
const blend = (previous: number, current: number, alpha: number) => previous + (current - previous) * alpha

function blendArm(previous: Arm | null, current: Arm | null, sampleMs: number) {
  if (!previous || !current) return current
  const directionDelta = angularDelta(previous.direction, current.direction)
  const change = Math.max(
    Math.abs(previous.elevation - current.elevation) / 35,
    Math.abs(previous.flexion - current.flexion) / 35,
    Math.abs(previous.height - current.height) / 0.45,
    Math.abs(previous.forward - current.forward) / 0.45,
  )
  const response = blend(slowResponseMs, fastResponseMs, Math.min(1, change))
  const alpha = -Math.expm1(-sampleMs / response)
  return {
    elevation: blend(previous.elevation, current.elevation, alpha),
    flexion: blend(previous.flexion, current.flexion, alpha),
    height: blend(previous.height, current.height, alpha),
    forward: blend(previous.forward, current.forward, alpha),
    direction: angularDelta(0, previous.direction + directionDelta * alpha),
    planeDeviation: current.planeDeviation === undefined || previous.planeDeviation === undefined
      ? current.planeDeviation : blend(previous.planeDeviation, current.planeDeviation, alpha),
  }
}

export function createManeevejFilter() {
  let previous: TimedPose | null = null

  return (pose: ManeevejFrame | null, timestamp: number): ManeevejFrame | null => {
    if (!pose) {
      previous = null
      return null
    }
    if (previous && timestamp <= previous.timestamp) return previous.pose
    const sampleMs = previous ? timestamp - previous.timestamp : Infinity
    if (!previous || sampleMs > resetAfterMs) {
      previous = { pose, timestamp }
      return pose
    }

    const { spread, headHeight } = previous.pose
    const spreadChange = spread !== null && pose.spread !== null ? Math.abs(pose.spread - spread) : 0
    const spreadAlpha = -Math.expm1(-sampleMs / blend(slowResponseMs, fastResponseMs, Math.min(1, spreadChange / 0.45)))
    const filtered = {
      left: blendArm(previous.pose.left, pose.left, sampleMs),
      right: blendArm(previous.pose.right, pose.right, sampleMs),
      spread: spread === null || pose.spread === null ? pose.spread : blend(spread, pose.spread, spreadAlpha),
      headHeight: blend(headHeight, pose.headHeight, -Math.expm1(-sampleMs / slowResponseMs)),
      headVisible: pose.headVisible,
    }
    previous = { pose: filtered, timestamp }
    return filtered
  }
}
