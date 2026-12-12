import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { supabase } from '../../lib/supabase'

export function WebsiteSatisfactionReminder({ userId, enabled }: { userId: string; enabled: boolean }) {
  const [open, setOpen] = useState(false)
  const attempted = useRef(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!enabled) {
      setOpen(false)
      return
    }
    const client = supabase
    if (!client || attempted.current) return

    const key = `momo-fitt.satisfaction-reminder.v1.${userId}`
    try {
      if (sessionStorage.getItem(key) === '1') return
    } catch {
      // The in-memory attempt still applies if session storage is unavailable.
    }

    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      if (document.querySelector('dialog[open]')) return
      attempted.current = true

      try {
        const { data, error } = await client.rpc('maybe_show_website_satisfaction_reminder')
          .abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error || data === 'not_due') {
          attempted.current = false
          return
        }

        try { sessionStorage.setItem(key, '1') }
        catch { /* The in-memory attempt covers this visit. */ }

        if (data === 'shown' && !document.querySelector('dialog[open]')) setOpen(true)
      } catch {
        attempted.current = false
      }
    }, 1000)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [enabled, userId])

  if (!enabled || !open) return null

  return <ConfirmDialog role="dialog" title="ประเมินความพึงพอใจเว็บไซต์"
    description="ช่วยบอกเราว่าการใช้ Momo Fitt เป็นอย่างไร แบบประเมินมี 5 ข้อ"
    cancelLabel="ไว้ทีหลัง" confirmLabel="ทำแบบประเมิน" pendingLabel="กำลังเปิดแบบประเมิน" pending={false}
    onCancel={() => setOpen(false)}
    onConfirm={() => { setOpen(false); navigate('/feedback') }} />
}
