import { CalendarPlusIcon, PhoneIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { type Followup, FOLLOWUP_REASONS, useCloseFollowup, useCreateFollowup } from '@/api/followups'
import { usePatient } from '@/api/patients'
import { ChoiceChip } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { Phone } from '@/components/shared/phone'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { ErrorState, InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useReadOnly } from '@/hooks/use-read-only'
import { addDays, formatDayNear, todayText } from '@/lib/datetime'
import { formatPhone } from '@/lib/phone'
import { CALL_AGAIN, followupMessage, NO_ANSWER, OUTCOMES } from './followup-text'

/** Call, then say how it went. Mount it only while it is open. */
export function FollowupSheet({ followup, onClose }: { followup: Followup; onClose: () => void }) {
  const me = useMe()
  const readOnly = useReadOnly()
  const patient = usePatient(followup.patient_id)
  const close = useCloseFollowup()
  const create = useCreateFollowup()
  const [outcome, setOutcome] = useState('')
  const [chosenDays, setChosenDays] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const chooseOutcome = (text: string) => {
    setOutcome(text)
    setProblem('')
  }
  const busy = close.isPending || create.isPending

  // Nobody answered: try again tomorrow, unless they chose something else.
  const againInDays = chosenDays ?? (outcome === NO_ANSWER ? 1 : 0)
  const message = followupMessage(followup.reason, followup.full_name, me.clinic.name)

  async function finish(status: 'done' | 'cancelled') {
    if (status === 'done' && !outcome.trim()) return setProblem('Choose or write how it went.')
    setProblem('')
    try {
      await close.mutateAsync({ id: followup.id, status, outcome: outcome.trim() || null })
    } catch (error) {
      return setProblem(errorMessage(error))
    }
    onClose()
    if (status === 'cancelled') return toast.success(`${followup.full_name} taken off the list`)
    if (againInDays === 0) return toast.success(`${followup.full_name}: done`)
    const due_on = addDays(todayText(), againInDays)
    try {
      await create.mutateAsync({ patient_id: followup.patient_id, due_on, reason: followup.reason })
      toast.success(`Saved. Next call to ${followup.full_name}: ${formatDayNear(due_on)}`)
    } catch (error) {
      toast.error(`Marked as done, but not put back on the list. ${errorMessage(error)}`)
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      desktop="side"
      title={followup.full_name}
      description={[FOLLOWUP_REASONS[followup.reason], followup.procedure].filter(Boolean).join(', ')}
      footer={
        <Button disabled={busy || readOnly} onClick={() => void finish('done')}>
          {busy ? 'Saving...' : 'Mark as done'}
        </Button>
      }
    >
      <div className="grid gap-6">
        {patient.isPending ? (
          <Skeleton className="h-24" />
        ) : !patient.data ? (
          <ErrorState error={patient.error} onRetry={() => void patient.refetch()} className="py-4" />
        ) : (
          <div className="grid gap-3">
            <MedicalAlert text={patient.data.medical_alerts} variant="box" />
            {patient.data.contact_consent ? (
              <>
                <Phone phone={followup.phone} name={followup.full_name} message={message} />
                <p className="rounded-lg bg-muted px-3 py-2.5 text-sm">
                  <span className="mb-0.5 block text-muted-foreground">WhatsApp message, ready to send</span>
                  {message}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-warning">This patient has not agreed to messages from the clinic. Call only if you need to.</p>
                <Button asChild variant="outline">
                  <a href={`tel:${followup.phone}`}>
                    <PhoneIcon />
                    <span className="tabular-nums">{formatPhone(followup.phone)}</span>
                  </a>
                </Button>
              </>
            )}
          </div>
        )}

        <Button asChild variant="secondary">
          <Link to={`/new?patient=${followup.patient_id}`}>
            <CalendarPlusIcon className="text-primary" />
            Book a visit
          </Link>
        </Button>

        <section className="grid gap-3">
          <FormField label="How did it go?">
            {(field) => (
              <Input {...field} value={outcome} maxLength={300} placeholder="Tap below or type" onChange={(e) => chooseOutcome(e.target.value)} />
            )}
          </FormField>
          <div className="flex flex-wrap gap-2">
            {OUTCOMES[followup.reason].map((text) => (
              <ChoiceChip key={text} selected={outcome === text} onClick={() => chooseOutcome(text)}>
                {text}
              </ChoiceChip>
            ))}
          </div>
        </section>

        <section className="grid gap-3" aria-label="Call again?">
          <h3 className="text-sm font-medium">Call again?</h3>
          <div className="flex flex-wrap gap-2">
            {CALL_AGAIN.map(({ days, label }) => (
              <ChoiceChip key={days} selected={againInDays === days} onClick={() => setChosenDays(days)}>
                {label}
              </ChoiceChip>
            ))}
          </div>
        </section>
        <InlineError>{problem}</InlineError>
        <Button variant="ghost" className="justify-self-start px-2 text-muted-foreground" disabled={busy || readOnly} onClick={() => void finish('cancelled')}>
          Not needed, take off the list
        </Button>
      </div>
    </ResponsiveSheet>
  )
}
