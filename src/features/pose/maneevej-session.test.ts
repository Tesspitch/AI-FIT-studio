import { describe, expect, it } from 'vitest'
import { getRestSeconds, getRoundScore, getRoundSeconds, getRoutineStep, groupRoundsForStorage, initialSession, routineReducer, summarizeManeevej, type RoundResult } from './maneevej-session'

const result: RoundResult = { left: 0, right: 0, score: 100, elapsedMs: 4500 }

describe('Maneevej set', () => {
  it('completes exercises 1–5 in each set and rests 10 seconds between steps', () => {
    let state = routineReducer(initialSession, { type: 'start', roundIndex: 0 })
    for (let index = 0; index < 10; index++) {
      expect(state.rounds.length).toBe(index)
      expect(state.phase).toBe('active')
      expect(getRoutineStep(state.roundIndex)).toEqual({ exerciseIndex: index % 5, setNumber: index < 5 ? 1 : 2 })
      const finishedAt = 1000 * (index + 1)
      state = routineReducer(state, { type: 'finish', roundIndex: index, finishedAt, result })
      const rest = getRestSeconds(index + 1)
      expect(rest).toBe(index === 9 ? 0 : 10)
      expect(state.restUntil).toBe(rest ? finishedAt + rest * 1000 : null)
      expect(state.phase).toBe(index === 9 ? 'done' : 'rest')
      if (state.restUntil !== null) {
        const ended = { type: 'rest-ended', roundIndex: index + 1, now: state.restUntil } as const
        expect(routineReducer(state, { ...ended, now: ended.now - 1 })).toBe(state)
        expect(routineReducer(state, { type: 'start', roundIndex: index + 1 })).toBe(state)
        state = routineReducer(state, ended)
      }
    }
    expect(state.rounds.reduce((elapsed, round) => elapsed + round.elapsedMs, 0)).toBe(45000)
    expect(routineReducer(state, { type: 'restart' })).toEqual(initialSession)
  })

  it('keeps both sets of each exercise adjacent for the existing save RPC', () => {
    expect(groupRoundsForStorage([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual([1, 6, 2, 7, 3, 8, 4, 9, 5, 10])
  })

  it('ignores repeated completion and events from a previous round', () => {
    const completed = { type: 'finish', roundIndex: 0, finishedAt: 5000, result } as const
    let state = routineReducer(initialSession, { type: 'start', roundIndex: 0 })
    state = routineReducer(state, completed)
    expect(routineReducer(state, completed)).toBe(state)
    expect(routineReducer(state, { type: 'start', roundIndex: 0 })).toBe(state)
    const second = routineReducer(state, { type: 'rest-ended', roundIndex: 1, now: 20000 })
    expect(second.phase).toBe('active')
    expect(routineReducer(second, completed)).toBe(second)
  })

  it('adds two seconds to a clip and uses a 25-second default without usable metadata', () => {
    expect(getRoundSeconds(20)).toBe(22)
    expect(getRoundSeconds(12.25)).toBe(14.25)
    for (const duration of [null, 0, NaN, Infinity]) expect(getRoundSeconds(duration)).toBe(25)
  })

  it('leaves insufficient camera data unscored and averages exercises equally', () => {
    expect(getRoundScore({ sequence: 100, motion: 80, control: 60, nextStep: null }, 300, 1000)).toBe(87)
    expect(getRoundScore({ sequence: 100, motion: 100, control: 97, nextStep: null }, 300, 1000)).toBe(99.6)
    const partial = { sequence: 50, motion: 80, control: 60, nextStep: 3 }
    expect(getRoundScore(partial, 500, 1000)).toBe(62)
    expect(getRoundScore(partial, 499, 1000)).toBeNull()
    const scores = [100, 0, 0, null, 0, null, 0, 100, null, 0] as const
    const summary = summarizeManeevej(scores.map((score) => ({ ...result, score })))
    expect(summary.exercises.map((exercise) => exercise.score)).toEqual([100, 0, 50, null, 0])
    expect(summary.score).toBe(37.5)
    expect(summary.durationMs).toBe(45000)
  })
})
