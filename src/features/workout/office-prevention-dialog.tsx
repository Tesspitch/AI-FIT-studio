import { X } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import poster from '../../assets/office-syndrome-prevention.png'
import { Button } from '../../components/ui/button'

export function OfficePreventionDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return <dialog ref={dialogRef} className="confirm-dialog office-prevention-dialog"
    aria-labelledby="office-prevention-title"
    onCancel={(event) => {
      event.preventDefault()
      onClose()
    }}>
    <div className="office-prevention-header">
      <h2 id="office-prevention-title">แนวทางป้องกันออฟฟิศซินโดรม</h2>
      <Button variant="ghost" aria-label="ปิด" onClick={onClose} autoFocus><X size={20} aria-hidden="true" /></Button>
    </div>
    <div className="office-prevention-poster">
      <img src={poster} width={559} height={751} alt="" />
      <ol className="sr-only">
        <li>ลุกเดิน เปลี่ยนอิริยาบถ หรือยืดเหยียดเบา ๆ ทุก 30–60 นาที</li>
        <li>ปรับโต๊ะและเก้าอี้ให้เหมาะกับสรีระ</li>
        <li>วางขอบบนของจอให้อยู่ประมาณระดับสายตาหรือต่ำกว่าเล็กน้อย</li>
        <li>นั่งให้หลังพิงพนัก ผ่อนคลายไหล่ และวางเท้าราบกับพื้นหรือที่พักเท้า</li>
        <li>ละสายตาจากหน้าจอเป็นระยะ</li>
        <li>ออกกำลังกายและยืดเหยียดอย่างสม่ำเสมอ</li>
      </ol>
    </div>
  </dialog>
}
