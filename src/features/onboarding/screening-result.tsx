import { useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { maneevejVariants } from '../pose/maneevej-variants'
import mascot from '../../assets/momo-screening-result.png'
import type { ScreeningAnswers } from './screening'

const painAdvice = [
  { max: 0, tone: 'neutral', title: 'ไม่รู้สึกปวด (No Pain)', notes: [
    'เลือกกายบริหารจังหวะช้า (Slow) หรือจังหวะเร็ว (Fast) ตามความสะดวกและความพร้อมของร่างกาย',
  ] },
  { max: 3, tone: 'green', title: 'ระดับความปวดเล็กน้อย (Mild Pain)', notes: [
    'เริ่มด้วยจังหวะที่สบาย หากเคลื่อนไหวแล้วอาการไม่เพิ่มขึ้นและรู้สึกพร้อม สามารถเลือกจังหวะเร็ว (Fast) ได้',
    'หากปวดเพิ่มขึ้นระหว่างฝึก ให้ลดความเร็วหรือหยุดพัก',
  ] },
  { max: 6, tone: 'yellow', title: 'ระดับความปวดปานกลาง (Moderate Pain)', notes: [
    'หากพร้อมและขยับแล้วอาการไม่เพิ่มขึ้น ให้เริ่มด้วยจังหวะช้า (Slow)',
    'หากอาการปวดไม่ดีขึ้นหรือรบกวนชีวิตประจำวัน ควรปรึกษาบุคลากรทางการแพทย์',
  ] },
  { max: 10, tone: 'red', title: 'ระดับความปวดรุนแรง (Severe Pain)', notes: [
    'หยุดกิจกรรมที่ทำให้ปวดมากขึ้น และพบบุคลากรทางการแพทย์เพื่อประเมินอาการก่อนกลับมาออกกำลังกาย',
  ] },
]

const sittingAdvice = {
  under_thirty_minutes: { tone: 'green', title: 'นั่งน้อยกว่า 30 นาที — มีความเสี่ยงต่ำ',
    note: 'รักษาพฤติกรรมนี้และเคลื่อนไหวร่างกายอย่างสม่ำเสมอ' },
  thirty_minutes_to_one_hour: { tone: 'yellow', title: 'นั่ง 30 นาที–1 ชั่วโมง — เริ่มมีความเสี่ยง',
    note: 'ลุกเปลี่ยนอิริยาบถ ยืนหรือเดินเป็นระยะ เพื่อลดการนั่งต่อเนื่อง' },
  one_to_two_hours: { tone: 'orange', title: 'นั่ง 1–2 ชั่วโมง — มีความเสี่ยงปานกลาง',
    note: 'แบ่งช่วงนั่งให้สั้นลง และหาเวลายืดเหยียดเบา ๆ ระหว่างวัน' },
  over_two_hours: { tone: 'red', title: 'นั่งมากกว่า 2 ชั่วโมง — มีความเสี่ยงสูง',
    note: 'หลีกเลี่ยงการนั่งต่อเนื่อง ลุกเปลี่ยนอิริยาบถและขยับเป็นระยะ หากมีอาการปวดร่วมด้วย ควรปรึกษาบุคลากรทางการแพทย์' },
}

export function ScreeningResult({ answers, onContinue }: { answers: ScreeningAnswers; onContinue: () => void }) {
  const navigate = useNavigate()
  const { pain_score, sitting_duration } = answers
  const pain = painAdvice.find(({ max }) => pain_score <= max) ?? painAdvice[3]
  const sitting = Object.entries(sittingAdvice).find(([duration]) => duration === sitting_duration)?.[1]
  const canOpenStudio = pain_score < 7
  const studioUrl = pain_score >= 4 ? maneevejVariants.slow.url : '/studio'

  return <ConfirmDialog role="dialog" title="ผลคัดกรองก่อนเริ่มฝึก"
    description="คำแนะนำเบื้องต้นจากคะแนนความปวดและระยะเวลาที่คุณนั่งต่อเนื่อง"
    confirmLabel={canOpenStudio ? 'ไปทำกายบริหาร' : 'ดำเนินการต่อ'}
    pendingLabel="กำลังเปิด" pending={false} cancelLabel="ไว้ทีหลัง"
    onCancel={canOpenStudio ? onContinue : undefined}
    onConfirm={() => {
      if (canOpenStudio) navigate(studioUrl)
      onContinue()
    }}>
    <div className="screening-result-content">
      <img src={mascot} width="480" height="221" alt="" />
      <section data-tone={pain.tone}>
        <h3>{pain.title}</h3>
        <p className="screening-result-score">{pain_score} / 10</p>
        <ul>{pain.notes.map((note) => <li key={note}>{note}</li>)}</ul>
      </section>
      {sitting && <section data-tone={sitting.tone}>
        <h3>{sitting.title}</h3>
        <p>{sitting.note}</p>
        <small>ระดับนี้จัดตามช่วงเวลาที่ตอบในแบบคัดกรอง</small>
      </section>}
    </div>
  </ConfirmDialog>
}
