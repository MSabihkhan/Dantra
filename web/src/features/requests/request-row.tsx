import { ArrowRightIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage, hasCode } from '@/api/client'
import { type ChangeRequest, type Slot, useAcceptRequest } from '@/api/schedule'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { Phone } from '@/components/shared/phone'
import { Button } from '@/components/ui/button'
import { ClashNotice } from '@/features/booking/clash-notice'
import { aboutMessage, visitReason } from '@/features/visits/visit-text'
import { useNow } from '@/hooks/use-now'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatDayTime, minutesBetween } from '@/lib/datetime'
import { DeclineSheet } from './decline-sheet'
import { OtherTimeSheet } from './other-time-sheet'
import { type Answer, wantedText } from './request-text'

interface RequestRowProps {
  request: ChangeRequest
  onAnswered: (answer: Answer) => void
  /** Someone else answered it first. */
  onGone: () => void
}
export function RequestRow({ request, onAnswered, onGone }: RequestRowProps) {
  const { visit, kind, message } = request
  const me = useMe()
  const now = useNow()
  const readOnly = useReadOnly()
  const accept = useAcceptRequest()
  const [sheet, setSheet] = useState<'time' | 'decline' | null>(null)
  /** A time staff chose instead of the one asked for. */
  const [slot, setSlot] = useState<Slot | null>(null)
  const [problem, setProblem] = useState<unknown>(null)

  const target = slot?.starts_at ?? request.wanted_start
  const passed = kind === 'move' && !!target && target <= now
  const busy = accept.isPending || readOnly
  const clashes = hasCode(problem, 'chair_clash', 'patient_clash', 'dentist_clash', 'outside_hours', 'time_off')

  async function send(chosen: Slot | null = slot) {
    setProblem(null)
    try {
      const changed = await accept.mutateAsync({ id: request.id, ...chosen })
      onAnswered({ kind: kind === 'move' ? 'moved' : 'cancelled', visit: changed })
    } catch (error) {
      if (!hasCode(error, 'request_already_answered', 'not_found')) return setProblem(error)
      toast.error(errorMessage(error))
      onGone()
    }
  }

  return (
    <article aria-label={`${visit.patient}: ${wantedText(request)}`} className="grid gap-4 px-4 py-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-medium">{visit.patient}</h2>
          <p className="text-sm text-muted-foreground">{visitReason(visit)}</p>
          <MedicalAlert text={visit.medical_alerts} className="mt-1" />
        </div>
        <Phone
          phone={visit.phone}
          name={visit.patient}
          variant="icons"
          message={aboutMessage({ name: visit.patient, clinic: me.clinic.name, startsAt: visit.starts_at })}
        />
      </header>

      <dl className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg bg-muted px-3 py-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Booked now</dt>
          <dd className="font-medium">{formatDayTime(visit.starts_at)}</dd>
        </div>
        <ArrowRightIcon className="size-4 text-muted-foreground" aria-hidden />
        <div>
          <dt className="text-muted-foreground">{wantedText(request)}</dt>
          <dd className="font-medium">
            {kind === 'cancel' ? 'No visit' : request.wanted_start ? formatDayTime(request.wanted_start) : 'No time given'}
          </dd>
        </div>
      </dl>
      <p className="-mt-1 text-sm text-muted-foreground">
        {visit.dentist}, {visit.chair}
      </p>
      {message && (
        <blockquote className="border-l-2 pl-3 text-sm">
          <span className="sr-only">Message from the patient: </span>
          {message}
        </blockquote>
      )}

      {problem !== null && (
        <ClashNotice
          problem={problem}
          branchId={visit.branch_id}
          dentistId={visit.dentist_id}
          minutes={minutesBetween(visit.starts_at, visit.ends_at)}
          after={target && target > now ? target : now}
          onPick={(next) => {
            setSlot(next)
            setProblem(null)
          }}
        />
      )}
      {passed && <p className="text-sm text-warning">The time they asked for has passed. Choose another one.</p>}

      <div className="flex flex-col gap-2 md:flex-row">
        {kind === 'cancel' ? (
          <Button disabled={busy} onClick={() => void send()}>
            {accept.isPending ? 'Saving...' : 'Accept, cancel the visit'}
          </Button>
        ) : (
          target &&
          !passed && (
            <Button disabled={busy || clashes} onClick={() => void send()}>
              {accept.isPending ? 'Moving...' : slot ? `Move to ${formatDayTime(slot.starts_at)}` : 'Accept this time'}
            </Button>
          )
        )}
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          {kind === 'move' && (
            <Button variant="outline" disabled={busy} onClick={() => setSheet('time')}>
              Other time
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={() => setSheet('decline')}>
            Decline
          </Button>
        </div>
      </div>

      {sheet === 'time' && (
        <OtherTimeSheet
          request={request}
          onClose={() => setSheet(null)}
          onChoose={(chosen) => {
            setSlot(chosen)
            void send(chosen)
          }}
        />
      )}
      {sheet === 'decline' && (
        <DeclineSheet
          request={request}
          onClose={() => setSheet(null)}
          onDeclined={(reply) => onAnswered({ kind: 'declined', visit, reply })}
        />
      )}
    </article>
  )
}
