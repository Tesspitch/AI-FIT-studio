import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'

const inviteStorageKey = 'office-reset.referral'
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const inviteLifetimeMs = 7 * 24 * 60 * 60 * 1000
type Invite = { code: string; token: string; openedAt: number }

export function referralId(value: unknown): string | null {
  return typeof value === 'string' && uuidPattern.test(value) ? value.toLowerCase() : null
}

function getInvite(): Invite | null {
  try {
    const stored = JSON.parse(localStorage.getItem(inviteStorageKey) ?? 'null')
    const code = referralId(stored?.code)
    const token = referralId(stored?.token)
    const openedAt = stored?.openedAt
    return code && token && typeof openedAt === 'number' && Date.now() - openedAt < inviteLifetimeMs
      ? { code, token, openedAt } : null
  } catch {
    return null
  }
}

function storeInvite(invite: Invite | null) {
  try {
    if (invite) localStorage.setItem(inviteStorageKey, JSON.stringify(invite))
    else localStorage.removeItem(inviteStorageKey)
  } catch {
    // The invite still works for sign-in in the current page.
  }
}

export function useOfficeReferral(search: string, user: User | null) {
  const code = referralId(new URLSearchParams(search).get('ref'))
  const [invite, setInvite] = useState(getInvite)
  const [resolvedCode, setResolvedCode] = useState<string | null>(invite?.code ?? null)
  const handledToken = useRef<string | null>(null)
  const needsInvite = Boolean(code && code !== resolvedCode && !user && supabase)

  useEffect(() => {
    const client = supabase
    if (!client || !code || !needsInvite) return
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => controller.abort(), 6000)
    async function openInvite(inviteCode: string, db: NonNullable<typeof client>) {
      try {
        const { data, error } = await db.rpc('office_referral_begin', { p_code: inviteCode }).abortSignal(controller.signal)
        const token = error ? null : referralId(data)
        if (active) {
          const next = token ? { code: inviteCode, token, openedAt: Date.now() } : null
          storeInvite(next)
          setInvite(next)
        }
      } catch {
        if (active) {
          storeInvite(null)
          setInvite(null)
        }
      } finally {
        window.clearTimeout(timeout)
        if (active) setResolvedCode(inviteCode)
      }
    }
    void openInvite(code, client)
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [code, needsInvite])

  const userId = user?.id
  const signupToken = referralId(user?.user_metadata.office_referral_token)
  const token = signupToken ?? invite?.token ?? null
  useEffect(() => {
    const client = supabase
    if (!client || !token || !userId || handledToken.current === token) return
    const controller = new AbortController()
    void (async () => {
      try {
        const { error } = await client.rpc('office_referral_accept', { p_token: token }).abortSignal(controller.signal)
        if (error || controller.signal.aborted) return
        handledToken.current = token
        storeInvite(null)
        setInvite(null)
      } catch {
        // Keep the saved token so the next visit can retry attribution.
      }
    })()
    return () => controller.abort()
  }, [token, userId])

  return { inviteToken: invite?.token ?? null, invitePending: needsInvite }
}
