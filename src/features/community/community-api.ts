import { supabase } from '../../lib/supabase'

const communityReturnKey = 'momo-fitt.community-return'
export const isCommunityPath = (path: string) => /^\/community(?:\/[0-9a-f-]{36})?\/?$/i.test(path)

export function storeCommunityReturn(path: string) {
  try {
    if (isCommunityPath(path)) sessionStorage.setItem(communityReturnKey, path)
    else sessionStorage.removeItem(communityReturnKey)
  } catch {
    // Authentication is still available when browser storage is disabled.
  }
}

export function takeCommunityReturn() {
  try {
    const path = sessionStorage.getItem(communityReturnKey)
    sessionStorage.removeItem(communityReturnKey)
    return path && isCommunityPath(path) ? path : null
  } catch {
    return null
  }
}

export type SharedWorkout = { name: string; score: number | null; unit: string; duration_ms: number | null }
export type CommunityAuthor = { name: string; avatar: string | null }
export type CommunityItem = {
  id: string
  author: CommunityAuthor | null
  own: boolean
  created_at: string
  edited_at: string | null
  likes: number
  liked: boolean
}
export type CommunityPost = CommunityItem & { body: string; workout: SharedWorkout | null; comments: number }
export type CommunityComment = CommunityItem & { body: string | null; parent_id: string | null }
export type CommunityReport = { id: string; reason: string; body: string; workout: SharedWorkout | null; comment: boolean }

export async function communityRpc<T>(name: string, args: Record<string, unknown> = {}, signal?: AbortSignal) {
  if (!supabase) throw new Error('Supabase unavailable')
  const request = supabase.rpc(name, args)
  const { data, error } = await (signal ? request.abortSignal(signal) : request)
  if (error) throw error
  return data as T
}

export function communityAction(post: string, action: 'comment' | 'edit' | 'delete' | 'like' | 'report',
  options: { comment?: string; body?: string; liked?: boolean; request?: string } = {}) {
  return communityRpc<void>('community_action', {
    p_post: post, p_comment: options.comment ?? null, p_action: action,
    p_body: options.body ?? null, p_liked: options.liked ?? null, p_request: options.request ?? null,
  })
}
