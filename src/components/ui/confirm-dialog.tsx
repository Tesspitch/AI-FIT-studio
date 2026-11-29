import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Button } from './button'

type ConfirmDialogProps = {
  title: string
  description: string
  confirmLabel: string
  pendingLabel: string
  pending: boolean
  cancelLabel?: string
  role?: 'dialog' | 'alertdialog'
  error?: string
  onCancel?: () => void
  onConfirm: () => void
  children?: ReactNode
}

export function ConfirmDialog({ title, description, confirmLabel, pendingLabel, pending, error,
  cancelLabel = 'ยกเลิก', role = 'alertdialog',
  onCancel, onConfirm, children }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const id = useId()

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousFocus = document.activeElement
    dialog.showModal()
    const initialFocus = cancelRef.current ?? titleRef.current
    initialFocus?.focus({ preventScroll: true })
    return () => {
      dialog.close()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [])

  return <dialog ref={dialogRef} className="confirm-dialog" role={role}
    aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onCancel={(event) => {
      event.preventDefault()
      if (!pending) onCancel?.()
    }}>
    <h2 id={`${id}-title`} ref={titleRef} tabIndex={-1}>{title}</h2>
    <p id={`${id}-description`}>{description}</p>
    {children}
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    <div className="confirm-dialog-actions">
      {onCancel && <Button ref={cancelRef} variant="outline" disabled={pending} onClick={onCancel}>{cancelLabel}</Button>}
      <Button disabled={pending} aria-busy={pending} onClick={onConfirm}>{pending ? pendingLabel : confirmLabel}</Button>
    </div>
  </dialog>
}
