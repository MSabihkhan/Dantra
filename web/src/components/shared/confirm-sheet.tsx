import { type ReactNode, useState } from 'react'
import { errorMessage } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from './form-field'
import { ResponsiveSheet } from './responsive-sheet'
import { InlineError } from './states'

interface ConfirmSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** What will happen, in one sentence. */
  description?: ReactNode
  /** Say what the button does: "Cancel visit", not "OK". */
  confirmLabel: string
  destructive?: boolean
  /** Set to ask for a written reason. */
  reasonLabel?: string
  /** Do the work here. If it throws, the message is shown and the sheet stays open. */
  onConfirm: (reason: string) => Promise<unknown>
}

export function ConfirmSheet(props: ConfirmSheetProps) {
  // The body mounts fresh on every opening, so old text and errors never come back.
  return props.open ? <OpenConfirmSheet {...props} /> : null
}

function OpenConfirmSheet({
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  reasonLabel,
  onConfirm,
}: ConfirmSheetProps) {
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function confirm() {
    if (reasonLabel && !reason.trim()) return setProblem('Please write a reason.')
    setBusy(true)
    setProblem('')
    try {
      await onConfirm(reason.trim())
      onOpenChange(false)
    } catch (error) {
      setProblem(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="max-md:order-2">
            Go back
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} disabled={busy} onClick={() => void confirm()}>
            {busy ? 'Saving...' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        {reasonLabel && (
          <FormField label={reasonLabel}>
            {(field) => <Textarea {...field} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />}
          </FormField>
        )}
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
