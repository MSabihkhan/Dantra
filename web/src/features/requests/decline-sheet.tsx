import { useState } from 'react'
import { errorMessage } from '@/api/client'
import { type ChangeRequest, useDeclineRequest } from '@/api/schedule'
import { ChoiceChip } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatDayTime } from '@/lib/datetime'

const REPLIES = {
  move: ['That time is full.', 'The dentist is away then.', 'Please call us to find a time.'],
  cancel: ['Please call us about this visit.'],
}

interface DeclineSheetProps {
  request: ChangeRequest
  onClose: () => void
  onDeclined: (reply?: string) => void
}
/** Mount it only while it is open. */
export function DeclineSheet({ request, onClose, onDeclined }: DeclineSheetProps) {
  const decline = useDeclineRequest()
  const [reply, setReply] = useState('')
  const [problem, setProblem] = useState('')

  async function send() {
    const text = reply.trim() || undefined
    setProblem('')
    try {
      await decline.mutateAsync({ id: request.id, reply: text })
      onClose()
      onDeclined(text)
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Decline this request?"
      description={`The visit of ${request.visit.patient} stays as it is: ${formatDayTime(request.visit.starts_at)}`}
      footer={
        <>
          <Button variant="outline" className="max-md:order-2" onClick={onClose}>
            Go back
          </Button>
          <Button variant="destructive" disabled={decline.isPending} onClick={() => void send()}>
            {decline.isPending ? 'Saving...' : 'Decline request'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <FormField label="Reply to the patient" optional hint="You can send it on WhatsApp in the next step.">
          {(field) => <Textarea {...field} value={reply} maxLength={300} onChange={(e) => setReply(e.target.value)} />}
        </FormField>
        <div className="flex flex-wrap gap-2">
          {REPLIES[request.kind].map((text) => (
            <ChoiceChip key={text} selected={reply === text} onClick={() => setReply(text)}>
              {text}
            </ChoiceChip>
          ))}
        </div>
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
