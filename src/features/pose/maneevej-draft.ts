import { routineRestSeconds, totalRounds, type ManeevejSession } from './maneevej-session'
import type { ManeevejWorkout } from '../workout/save-maneevej-routine'
import type { ManeevejVariant } from './maneevej-variants'

export type RoutineRun = Pick<ManeevejWorkout, 'id' | 'startedAt'>
export type RoutineDraft = {
  run: RoutineRun
  session: ManeevejSession
  restRemainingMs: number
}

export function routineDraftKey(userId: string, speed: ManeevejVariant['speed']) {
  return `momo-fitt.maneevej-draft.v1.${userId}.${speed}`
}

export function readRoutineDraft(key: string): RoutineDraft | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null') as RoutineDraft | null
    if (!value || typeof value.run?.id !== 'string' || !Number.isFinite(value.run.startedAt)) return null
    const { session, restRemainingMs } = value
    if (!session || (session.phase !== 'active' && session.phase !== 'rest') ||
      !Number.isInteger(session.roundIndex) || session.roundIndex < 0 || session.roundIndex >= totalRounds * 2 ||
      !Array.isArray(session.rounds) || session.rounds.length !== session.roundIndex ||
      !session.rounds.every((round, index) => round?.roundIndex === index && Number.isFinite(round.elapsedMs)) ||
      !Number.isFinite(restRemainingMs) || restRemainingMs < 0) return null
    const setCount = session.roundIndex >= totalRounds ? 2 : undefined
    return { ...value, session: { ...session, setCount },
      restRemainingMs: Math.min(restRemainingMs, routineRestSeconds * 1000) }
  } catch {
    return null
  }
}
