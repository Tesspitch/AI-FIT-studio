import type { PhaseObservation } from './maneevej'

export type ManeevejFeedback = {
  status: 'working' | 'passed' | 'adjust' | 'recovering' | 'missing' | 'complete'
  stage: number
  message?: string
}

const hintHoldMs = 550
const passHoldMs = 900
const maxHintSampleGapMs = 150

export function createManeevejFeedback() {
  let current: ManeevejFeedback | undefined
  let hintSince: number | undefined
  let lastHint: string | null = null
  let lastStage = -1
  let lastTime = -Infinity
  let passedUntil = -Infinity

  function publish(status: ManeevejFeedback['status'], stage: number, message?: string) {
    if (current?.status !== status || current.stage !== stage || current.message !== message) {
      current = { status, stage, message }
    }
    return current
  }

  return (observation: PhaseObservation | undefined, now: number) => {
    if (!observation || current?.status === 'complete') return current
    const { stage, tracking, passed, complete, hint } = observation
    if (stage !== lastStage || hint !== lastHint || tracking !== 'tracking' || now - lastTime > maxHintSampleGapMs) {
      hintSince = undefined
    }
    lastStage = stage
    lastHint = hint
    lastTime = now
    if (tracking !== 'tracking') {
      passedUntil = -Infinity
      return publish(tracking, stage)
    }
    if (complete) return publish('complete', passed ?? stage)
    if (passed !== undefined) {
      hintSince = undefined
      passedUntil = now + passHoldMs
      return publish('passed', passed)
    }
    if (now < passedUntil && current?.status === 'passed') return current
    if (hint) {
      hintSince ??= now
      if (now - hintSince >= hintHoldMs) return publish('adjust', stage, hint)
    }
    return publish('working', stage)
  }
}
