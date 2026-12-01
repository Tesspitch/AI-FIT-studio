import { ChevronDown } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

const ages = Array.from({ length: 120 }, (_, index) => index + 1)

export function AgeWheel({ age, disabled }: { age: number | null; disabled: boolean }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const wheel = useRef<HTMLDivElement>(null)
  const openingIndex = useRef(0)
  const options = [null, ...ages]
  if (age !== null && !ages.includes(age)) options.push(age)
  const initialIndex = options.indexOf(age)
  const [selected, setSelected] = useState(initialIndex)
  const [open, setOpen] = useState(false)
  const selectedAge = options[selected]

  useLayoutEffect(() => {
    const viewport = wheel.current
    const row = viewport?.firstElementChild
    if (!open || !viewport || !row) return
    viewport.scrollTop = openingIndex.current * row.clientHeight
    viewport.focus({ preventScroll: true })
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  function select(index: number) {
    const viewport = wheel.current
    const row = viewport?.firstElementChild
    if (!viewport || !row || disabled) return
    const next = Math.max(0, Math.min(index, options.length - 1))
    viewport.scrollTop = next * row.clientHeight
    setSelected(next)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keyTargets: Record<string, number | undefined> = {
      ArrowUp: selected - 1, ArrowDown: selected + 1,
      PageUp: selected - 5, PageDown: selected + 5,
      Home: 1, End: options.length - 1,
    }
    const next = keyTargets[event.key]
    if (next === undefined) return
    event.preventDefault()
    select(next)
  }

  return <div className="age-field" onBlur={(event) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }} onKeyDown={(event) => {
    if (!open || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }}>
    <span id={`${id}-label`}>อายุ (ปี)</span>
    <button ref={trigger} type="button" className="age-field-trigger" disabled={disabled}
      aria-expanded={open} aria-controls={`${id}-picker`} aria-labelledby={`${id}-label ${id}-value`}
      onClick={() => {
        if (open) close()
        else {
          openingIndex.current = selected
          setOpen(true)
        }
      }}>
      <span id={`${id}-value`}>{selectedAge === null ? 'เลือกอายุ' : `${selectedAge} ปี`}</span>
      <ChevronDown size={17} aria-hidden="true" />
    </button>
    <div id={`${id}-picker`} className="age-field-picker" hidden={!open}>
      {open && <>
        <div className="age-wheel">
          <div ref={wheel} className="age-wheel-scroll" role="listbox" aria-labelledby={`${id}-label`}
            aria-required="true" aria-disabled={disabled} aria-activedescendant={`${id}-${selected}`}
            tabIndex={disabled ? -1 : 0} onKeyDown={onKeyDown} onScroll={(event) => {
              const viewport = event.currentTarget
              const rowHeight = viewport.firstElementChild?.clientHeight
              if (rowHeight) setSelected(Math.max(0, Math.min(options.length - 1, Math.round(viewport.scrollTop / rowHeight))))
            }}>
            {options.map((value, index) => <div id={`${id}-${index}`} className="age-wheel-option" key={value ?? 'empty'}
              role="option" aria-selected={index === selected} onClick={() => {
                if (disabled) return
                wheel.current?.focus({ preventScroll: true })
                select(index)
              }}>
              {value === null ? 'เลือกอายุ' : `${value} ปี`}
            </div>)}
          </div>
        </div>
        <button type="button" className="age-field-done" disabled={disabled} onClick={close}>เสร็จแล้ว</button>
      </>}
    </div>
    <input type="hidden" name="age" value={selectedAge ?? ''} />
  </div>
}
