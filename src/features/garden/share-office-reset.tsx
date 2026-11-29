import { Copy, Facebook, Instagram } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/button'
import { supabase } from '../../lib/supabase'
import { referralId } from '../account/office-referral'

const fertilizerReward = 10

function shareUrl() {
  const configured = import.meta.env.VITE_PUBLIC_SITE_URL?.trim()
  try {
    const url = new URL(configured || import.meta.env.BASE_URL, window.location.origin)
    if (url.protocol !== 'https:' || url.username || url.password
      || url.hostname === 'localhost' || url.hostname.endsWith('.localhost')
      || /^127\./.test(url.hostname) || url.hostname === '[::1]') return null
    url.search = ''
    url.hash = ''
    return url.href
  } catch {
    return null
  }
}

export function ShareOfficeReset() {
  const [instagram, setInstagram] = useState<'closed' | 'copied' | 'manual'>('closed')
  const [referral, setReferral] = useState<{ code: string; rewarded: number } | null | undefined>()
  const [attempt, setAttempt] = useState(0)
  const [linkStatus, setLinkStatus] = useState<'copied' | 'manual' | null>(null)
  const url = shareUrl()
  useEffect(() => {
    const client = supabase
    if (!client || !url) return
    const request = new AbortController()
    void Promise.resolve(client.rpc('office_referral_info').abortSignal(request.signal)).then(({ data, error }) => {
      if (request.signal.aborted) return
      const code = error ? null : referralId(data?.code)
      setReferral(code ? { code, rewarded: Number(data.rewarded) } : null)
    }).catch(() => {
      if (!request.signal.aborted) setReferral(null)
    })
    return () => request.abort()
  }, [url, attempt])

  const invitation = url && referral ? new URL(url) : null
  if (invitation && referral) invitation.searchParams.set('ref', referral.code)
  const inviteUrl = invitation?.href
  const sharedUrl = inviteUrl ?? url
  const facebook = new URL('https://www.facebook.com/sharer/sharer.php')
  if (sharedUrl) facebook.searchParams.set('u', sharedUrl)

  async function prepareInstagram() {
    if (!sharedUrl) return
    try {
      await navigator.clipboard.writeText(sharedUrl)
      setInstagram('copied')
    } catch {
      setInstagram('manual')
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setLinkStatus('copied')
    } catch {
      setLinkStatus('manual')
    }
  }

  return <section className="garden-share" aria-labelledby="garden-share-title">
    <h3 id="garden-share-title">ชวนเพื่อนมาใช้ Office Reset</h3>
    <p>ได้ปุ๋ย {fertilizerReward} แต้มเมื่อเพื่อนสมัครผ่านลิงก์ชวนและบันทึกการฝึกครั้งแรกสำเร็จ</p>
    {url ? <>
      {referral === undefined && <p role="status">กำลังโหลดลิงก์ชวนเพื่อน</p>}
      {referral === null && <div className="garden-share-actions">
        <p role="status">โหลดลิงก์ชวนเพื่อนไม่สำเร็จ</p>
        <Button variant="ghost" onClick={() => {
          setReferral(undefined)
          setAttempt((value) => value + 1)
        }}>ลองอีกครั้ง</Button>
      </div>}
      {referral && <p>เพื่อนฝึกสำเร็จแล้ว {referral.rewarded} คน · รับปุ๋ยแล้ว {referral.rewarded * fertilizerReward} แต้ม</p>}
      <div className="garden-share-actions">
        {inviteUrl && <Button onClick={() => void copyInvite()}>
          <Copy size={16} aria-hidden="true" />คัดลอกลิงก์ชวน
        </Button>}
        <Button asChild variant="outline">
          <a href={facebook.href} target="_blank" rel="noopener noreferrer">
            <Facebook size={16} aria-hidden="true" />แชร์ไป Facebook
          </a>
        </Button>
        <Button variant="outline" onClick={() => void prepareInstagram()}>
          <Instagram size={16} aria-hidden="true" />แชร์ไป Instagram
        </Button>
      </div>
      {linkStatus === 'copied' && <p role="status">คัดลอกลิงก์ชวนแล้ว ส่งให้เพื่อนผ่านช่องทางไหนก็ได้</p>}
      {linkStatus === 'manual' && <input aria-label="ลิงก์ชวนเพื่อน" readOnly value={inviteUrl}
        onFocus={(event) => event.currentTarget.select()} />}
      {instagram !== 'closed' && <div className="garden-share-instagram">
        {instagram === 'copied' ? <p role="status">คัดลอกลิงก์แล้ว วางในสติกเกอร์ลิงก์บนสตอรี่ หรือส่งให้เพื่อนทางข้อความได้</p>
          : <>
            <p role="status"><Copy size={14} aria-hidden="true" />คัดลอกลิงก์ด้านล่าง แล้ววางในสตอรี่หรือข้อความบน Instagram</p>
            <input aria-label="ลิงก์ Office Reset" readOnly value={sharedUrl ?? ''} onFocus={(event) => event.currentTarget.select()} />
          </>}
        <Button asChild variant="ghost">
          <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">เปิด Instagram</a>
        </Button>
      </div>}
    </> : <p>การแชร์ใช้ได้เมื่อเปิดเว็บผ่านลิงก์ HTTPS สาธารณะ</p>}
  </section>
}
