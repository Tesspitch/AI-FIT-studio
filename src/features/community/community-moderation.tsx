import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { communityRpc, type CommunityReport } from './community-api'
import { WorkoutCard } from './workout-share'

export function CommunityModeration() {
  const [items, setItems] = useState<CommunityReport[] | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<CommunityReport | null>(null)
  const [pending, setPending] = useState(false)
  const [actionError, setActionError] = useState('')
  const busy = useRef(false)
  useEffect(() => {
    const request = new AbortController()
    void communityRpc<CommunityReport[]>('community_admin_reports', {}, request.signal)
      .then((data) => { if (!request.signal.aborted) setItems(data) })
      .catch(() => { if (!request.signal.aborted) setFailed(true) })
    return () => request.abort()
  }, [attempt])

  async function resolve(item: CommunityReport, hide: boolean) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setActionError('')
    try {
      await communityRpc<void>('community_admin_resolve', { p_report: item.id, p_hide: hide })
      setSelected(null)
      setItems((current) => current?.filter(({ id }) => id !== item.id) ?? null)
      setAttempt((value) => value + 1)
    } catch {
      setActionError('บันทึกผลการตรวจสอบไม่สำเร็จ')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <section className="panel admin-panel community-moderation" aria-labelledby="community-moderation-title">
    <h2 id="community-moderation-title">รายงานชุมชน</h2>
    {failed && <p role="alert">โหลดรายงานไม่สำเร็จ <Button variant="outline" onClick={() => {
      setFailed(false); setAttempt((value) => value + 1)
    }}>ลองอีกครั้ง</Button></p>}
    {!failed && items === null && <p role="status">กำลังโหลดรายงาน</p>}
    {items?.length === 0 && <p>ไม่มีรายงานที่รอตรวจสอบ</p>}
    {items?.map((item) => <article key={item.id} className="community-comment">
      <h3>{item.comment ? 'ความคิดเห็น' : 'โพสต์'}</h3>
      <p className="community-body">{item.body || (item.workout ? '' : 'ความคิดเห็นนี้ถูกลบแล้ว')}</p>
      {item.workout && <WorkoutCard workout={item.workout} />}
      <p className="community-body"><strong>เหตุผลที่รายงาน</strong> {item.reason}</p>
      <div className="community-comment-actions">
        <Button variant="outline" disabled={pending} onClick={() => void resolve(item, false)}>ปิดรายงาน</Button>
        <Button disabled={pending} onClick={() => { setActionError(''); setSelected(item) }}>ซ่อนเนื้อหา</Button>
      </div>
    </article>)}
    {!selected && actionError && <p role="alert">{actionError}</p>}
    {selected && <ConfirmDialog title="ซ่อนเนื้อหานี้หรือไม่?" description="สมาชิกจะมองไม่เห็นเนื้อหานี้ในชุมชน"
      confirmLabel="ซ่อนเนื้อหา" pendingLabel="กำลังบันทึก" pending={pending} error={actionError}
      onCancel={() => setSelected(null)} onConfirm={() => void resolve(selected, true)} />}
  </section>
}
