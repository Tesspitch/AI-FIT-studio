import { BookOpen, ChevronDown, ClipboardList } from 'lucide-react'
import type { ReactNode } from 'react'

function OfficeGuidePanel({ title, subtitle, icon, children }: {
  title: string
  subtitle?: string
  icon: ReactNode
  children: ReactNode
}) {
  return <details className="panel office-guide">
    <summary className="office-guide-summary">
      <span className="tile tile-lavender">{icon}</span>
      <span className="office-guide-label">
        <strong>{title}</strong>
        {subtitle && <span>{subtitle}</span>}
      </span>
      <ChevronDown className="office-guide-chevron" size={18} aria-hidden="true" />
    </summary>
    {children}
  </details>
}

export function OfficeSyndromeGuide() {
  return <OfficeGuidePanel title="รู้จักออฟฟิศซินโดรม"
    subtitle="พฤติกรรมเสี่ยง วิธีป้องกัน และอาการที่ควรพบแพทย์"
    icon={<BookOpen size={20} aria-hidden="true" />}>
    <article className="office-guide-content" aria-label="ความรู้เรื่องออฟฟิศซินโดรม">
      <section>
        <h2>ออฟฟิศซินโดรมคืออะไร?</h2>
        <p>ออฟฟิศซินโดรม (Office Syndrome) เป็นกลุ่มอาการปวดเมื่อย ตึงล้า หรือเจ็บบริเวณคอ บ่า ไหล่ หลัง และข้อมือ มักสัมพันธ์กับการนั่งทำงานหรือเรียนนาน ๆ การอยู่ในท่าเดิมหรือทำท่าซ้ำ ๆ การก้มคอหรือหลังค่อม การใช้คอมพิวเตอร์และมือถือเป็นเวลานาน การขยับตัวน้อย และการจัดโต๊ะทำงานที่ไม่เหมาะกับสรีระ</p>
      </section>
      <div className="office-guide-topics">
        <section>
          <h2>พฤติกรรมเสี่ยงที่ควรระวัง</h2>
          <ul>
            <li>นั่งทำงานติดต่อกันเกิน 1 ชั่วโมงโดยไม่ลุกเปลี่ยนอิริยาบถ</li>
            <li>นั่งหลังค่อม ไหล่ห่อ หรือก้มคอเล่นมือถือนาน ๆ</li>
            <li>วางจอสูงหรือต่ำจนต้องเงยหรือก้มคอ</li>
            <li>นั่งไขว่ห้างหรือค้างอยู่ในท่าที่ไม่สบายเป็นประจำ</li>
            <li>ใช้เมาส์หรือคีย์บอร์ดโดยงอหรือบิดข้อมือ</li>
            <li>จ้องจอต่อเนื่องจนล้าสายตา</li>
            <li>มีความเครียดและพักผ่อนไม่เพียงพอ</li>
          </ul>
        </section>
        <section>
          <h2>แนวทางป้องกัน</h2>
          <ul>
            <li>ลุกเดิน เปลี่ยนอิริยาบถ หรือยืดเหยียดเบา ๆ ทุก 30–60 นาที</li>
            <li>ปรับเก้าอี้และโต๊ะให้เหมาะกับสรีระ</li>
            <li>วางขอบบนของจอให้อยู่ประมาณระดับสายตาหรือต่ำกว่าเล็กน้อย</li>
            <li>นั่งให้หลังมีพนักรองรับ ผ่อนคลายไหล่ และวางเท้าราบกับพื้นหรือที่พักเท้า</li>
            <li>ละสายตาจากหน้าจอเป็นระยะ</li>
            <li>ออกกำลังกายและยืดเหยียดอย่างสม่ำเสมอ</li>
          </ul>
        </section>
      </div>
      <section className="office-guide-warning">
        <h2>อาการแบบไหนควรรีบพบแพทย์?</h2>
        <ul>
          <li>มีอาการชาหรืออ่อนแรงที่แขนหรือขา ปวดร้าวจากคอลงแขนหรือจากหลังลงขา</li>
          <li>มืออ่อนแรงจนทำของหล่นบ่อย เดินเซ หรือทรงตัวผิดปกติ</li>
          <li>ปวดร่วมกับไข้ หรือเริ่มปวดหลังอุบัติเหตุ</li>
        </ul>
        <p><strong>ไปห้องฉุกเฉินทันที</strong> หากมีอาการชาใหม่รอบอวัยวะเพศ ก้น หรือทวารหนัก ปัสสาวะไม่ออกหรือกลั้นปัสสาวะหรืออุจจาระไม่ได้ อ่อนแรงหรือชาที่ขาทั้งสองข้างร่วมกับปวดหลัง หรือเริ่มปวดหลังหลังอุบัติเหตุรุนแรง</p>
      </section>
      <section>
        <h2>ข้อควรจำสำหรับคนทำงาน</h2>
        <p>หากปวดต่อเนื่อง ปวดซ้ำบ่อย มีอาการชา หรืออ่อนแรง ควรพบแพทย์เพื่อประเมินตั้งแต่เนิ่น ๆ โดยไม่ต้องรอให้ปวดถึง 7 คะแนน หยุดพักเมื่อเริ่มมีอาการและหลีกเลี่ยงการฝืนทำงานท่าเดิม</p>
      </section>
      <div className="office-guide-sources">
        <span>แหล่งอ้างอิง</span>
        <a href="https://www.dms.go.th/Content/Select_Landding_page?contentId=56700">กรมการแพทย์</a>
        <a href="https://www.osha.gov/etools/computer-workstations">OSHA</a>
        <a href="https://www.nhs.uk/conditions/back-pain/">NHS เรื่องปวดหลัง</a>
        <a href="https://severnspine.nhs.uk/patient-area/adult-spine-conditions-and-procedures/cervical-neck/">NHS เรื่องอาการจากคอ</a>
      </div>
    </article>
  </OfficeGuidePanel>
}

export function OfficePainScoreGuide() {
  return <OfficeGuidePanel title="เช็ก Pain Score ออฟฟิศซินโดรม ปวดระดับไหน ดูแลยังไงดี ควรพักหรือพบแพทย์"
    icon={<ClipboardList size={20} aria-hidden="true" />}>
    <article className="office-guide-content" aria-label="การดูแลตามคะแนนความปวด">
      <div className="office-guide-topics office-pain-levels">
        <section>
          <h2>0 คะแนน · ไม่ปวดเลย</h2>
          <ul>
            <li>ป้องกันอาการปวดด้วยการจัดโต๊ะทำงานให้เหมาะกับสรีระ วางขอบบนของจอที่ระดับสายตาหรือต่ำกว่าเล็กน้อย และนั่งให้หลังมีพนักรองรับ</li>
            <li>ลุกเปลี่ยนอิริยาบถหรือยืดเหยียดเบา ๆ เป็นระยะ เช่น ทุก 45–60 นาที</li>
          </ul>
        </section>
        <section>
          <h2>1–3 คะแนน · ปวดเล็กน้อย</h2>
          <p>ยังพอทนได้ อาจรู้สึกตึงหรือปวดเล็กน้อยเมื่อขยับ</p>
          <ul>
            <li>พักจากงานหรือท่าที่กระตุ้นอาการ แล้วขยับหรือยืดคอ บ่า ไหล่ และหลังเบา ๆ เท่าที่สบาย</li>
            <li>ลองประคบอุ่นโดยห่อแผ่นประคบด้วยผ้าก่อนสัมผัสผิว เพื่อช่วยบรรเทาความตึง</li>
            <li>จัดคีย์บอร์ดและเมาส์ให้อยู่ใกล้ตัว ให้ไหล่ผ่อนคลายและข้อมืออยู่แนวเดียวกับแขน</li>
          </ul>
        </section>
        <section>
          <h2>4–6 คะแนน · ปวดปานกลาง</h2>
          <p>เริ่มรบกวนสมาธิ การทำงาน หรือกิจวัตรประจำวัน</p>
          <ul>
            <li>ลดกิจกรรมที่ทำให้ปวดเพิ่มชั่วคราวและสลับอิริยาบถบ่อยขึ้น</li>
            <li>ลองประคบอุ่นเพื่อบรรเทาความตึง หรือปรึกษานักกายภาพบำบัดเพื่อประเมินและวางแผนฟื้นฟู</li>
            <li>ถ้าอาการไม่ดีขึ้นในไม่กี่วันหรือรบกวนการนอนหรือการทำงาน ควรปรึกษาแพทย์หรือเภสัชกรก่อนเลือกใช้ยา</li>
          </ul>
        </section>
        <section>
          <h2>7–10 คะแนน · ปวดรุนแรงถึงมากที่สุด</h2>
          <p>ทนได้ยาก ขยับลำบาก หรือรบกวนชีวิตประจำวันมาก</p>
          <ul>
            <li>หยุดกิจกรรมที่ทำให้ปวดมากขึ้นและพบแพทย์เพื่อตรวจหาสาเหตุ</li>
            <li>หลีกเลี่ยงการนวดกดจุดแรง ๆ หรือซื้อยาใช้เองเพื่อฝืนทำกิจกรรมต่อก่อนประเมินอาการ</li>
          </ul>
        </section>
      </div>
      <p>หากปวดร่วมกับอาการชาหรืออ่อนแรงใหม่ หรือปวดหลังอุบัติเหตุ ควรรีบพบแพทย์แม้คะแนนความปวดจะต่ำ</p>
      <div className="office-guide-sources">
        <span>แหล่งอ้างอิง</span>
        <a href="https://www.osha.gov/etools/computer-workstations/">OSHA เรื่องการจัดโต๊ะทำงาน</a>
        <a href="https://www.hse.gov.uk/msd/dse/work-routine.htm">HSE เรื่องการพักจากหน้าจอ</a>
        <a href="https://www.nhs.uk/symptoms/neck-pain-and-stiff-neck/">NHS เรื่องปวดคอ</a>
        <a href="https://www.healthdirect.gov.au/symptoms/aches-and-pains/neck-pain">Healthdirect เรื่องการดูแลอาการปวดคอ</a>
      </div>
    </article>
  </OfficeGuidePanel>
}
