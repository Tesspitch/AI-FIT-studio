import type { PersonalProfile } from '../account/personal-profile'
import type { ScreeningAnswers } from '../onboarding/screening'
import type { satisfactionQuestions } from '../workout/workout-satisfaction'

export const userPageSize = 25
export const workoutPageSize = 20

export type AdminUser = {
  id: string; display_name: string | null; email: string | null; username: string | null
  created_at: string; screened: boolean; trained: boolean; surveyed: boolean
}

export type Report = {
  profile: PersonalProfile
  screening: (ScreeningAnswers & { completed_at: string }) | null
  survey: (Record<typeof satisfactionQuestions[number][0], number> & {
    completed_at: string
  }) | null
  post_workout_pain?: { score: number; completed_at: string } | null
  set_pain_assessments?: { session_id: string; set_number: number; score: number; completed_at: string }[]
  workouts: { id: string; started_at: string; duration_seconds: number | null; score: number | null;
    exercises: { name: string; score: number | null }[] }[]
}
