import { maneevejExercises } from './maneevej'
import { qualityScore, type RoundQuality } from './maneevej-scoring'

export const setsPerRoutine = 1
export const totalRounds = maneevejExercises.length * setsPerRoutine
export const routineRestSeconds = 5

export function getRoutineStep(roundIndex: number) {
  return {
    exerciseIndex: roundIndex % maneevejExercises.length,
    setNumber: Math.floor(roundIndex / maneevejExercises.length) + 1,
  }
}

export function groupRoundsForStorage<T>(rounds: readonly T[]) {
  return maneevejExercises.flatMap((_, exerciseIndex) =>
    rounds.filter((_, roundIndex) => getRoutineStep(roundIndex).exerciseIndex === exerciseIndex))
}

export const maneevejScoringVersion = 'maneevej-quality-v2'
export type RoundResult = { left: number; right: number; score: number | null; elapsedMs: number; quality?: RoundQuality | null }
export type RecordedRound = RoundResult & { roundIndex: number }

export function getRoundScore(quality: RoundQuality, visibleMs: number, durationMs: number) {
  if (quality.sequence !== 100 && visibleMs < durationMs / 2) return null
  return qualityScore(quality)
}

function averageScore(values: (number | null)[]) {
  const scored = values.filter((score) => score !== null)
  return scored.length ? Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length * 10) / 10 : null
}

export function summarizeManeevej(rounds: (RoundResult & { roundIndex?: number })[]) {
  const recorded = rounds.map((round, index) => ({ ...round, roundIndex: round.roundIndex ?? index }))
  const exercises = maneevejExercises.map(({ id, name }, index) => {
    const results = recorded.filter(({ roundIndex }) => getRoutineStep(roundIndex).exerciseIndex === index)
    return {
      id, name, rounds: results, score: averageScore(results.map(({ score }) => score)),
      durationMs: results.reduce((sum, round) => sum + round.elapsedMs, 0),
    }
  })
  return {
    exercises,
    score: averageScore(exercises.map(({ score }) => score)),
    durationMs: exercises.reduce((sum, exercise) => sum + exercise.durationMs, 0),
  }
}
export type ManeevejSession = {
  phase: 'ready' | 'active' | 'rest' | 'done'
  roundIndex: number
  rounds: RecordedRound[]
  restUntil: number | null
  assessedSets?: number
  setCount?: 2
}
type Action =
  | { type: 'start'; roundIndex: number }
  | { type: 'rest-ended'; roundIndex: number; now: number }
  | { type: 'skip-rest'; roundIndex: number }
  | { type: 'finish'; roundIndex: number; finishedAt: number; result: RoundResult }
  | { type: 'restore'; session: ManeevejSession }
  | { type: 'delay-rest'; roundIndex: number; pausedMs: number }
  | { type: 'pain-assessed'; roundIndex: number; now: number }
  | { type: 'restart' }

export const initialSession: ManeevejSession = { phase: 'ready', roundIndex: 0, rounds: [], restUntil: null }

export function getRestSeconds(completedRounds: number, setCount: number = setsPerRoutine) {
  if (completedRounds <= 0 || completedRounds >= maneevejExercises.length * setCount) return 0
  return routineRestSeconds
}

export function getRoundSeconds(clipSeconds: number | null) {
  return clipSeconds !== null && Number.isFinite(clipSeconds) && clipSeconds > 0 ? clipSeconds + 2 : 25
}

export function pendingPainSet(state: ManeevejSession) {
  const sets = state.rounds.length / maneevejExercises.length
  const setCount = state.setCount ?? setsPerRoutine
  const atSetBoundary = (state.phase === 'rest' && setCount === 2 && sets === 1) || (state.phase === 'done' && sets === setCount)
  return atSetBoundary && sets > (state.assessedSets ?? 0) ? sets : null
}

export function routineReducer(state: ManeevejSession, action: Action): ManeevejSession {
  if (action.type === 'restart') return initialSession
  if (action.type === 'restore') return action.session
  if (action.roundIndex !== state.roundIndex) return state
  if (action.type === 'pain-assessed') {
    const set = pendingPainSet(state)
    if (set === null) return state
    return { ...state, assessedSets: set, restUntil: state.phase === 'rest' ? action.now + routineRestSeconds * 1000 : null }
  }
  if (action.type === 'delay-rest') {
    return state.phase === 'rest' && state.restUntil !== null
      ? { ...state, restUntil: state.restUntil + action.pausedMs } : state
  }
  if (action.type === 'start') {
    return state.phase === 'ready' ? { ...state, phase: 'active', restUntil: null } : state
  }
  if (action.type === 'rest-ended' || action.type === 'skip-rest') {
    return state.phase === 'rest' && pendingPainSet(state) === null && state.restUntil !== null &&
      (action.type === 'skip-rest' || action.now >= state.restUntil)
      ? { ...state, phase: 'active', restUntil: null }
      : state
  }
  if (state.phase !== 'active') return state
  const roundIndex = state.roundIndex + 1
  const rounds = [...state.rounds, { ...action.result, roundIndex: state.roundIndex }]
  const setCount = state.setCount ?? setsPerRoutine
  const restSeconds = getRestSeconds(roundIndex, setCount)
  return {
    ...state,
    phase: roundIndex === maneevejExercises.length * setCount ? 'done' : restSeconds > 0 ? 'rest' : 'active',
    roundIndex,
    rounds,
    restUntil: restSeconds ? action.finishedAt + restSeconds * 1000 : null,
  }
}

export function formatRoutineTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
