import type { ReactNode } from 'react'
import { ArrowDownIcon } from '@phosphor-icons/react'
import type { PortalVisit } from '@/api/portal'
import { Button } from '@/components/ui/button'
import { formatTime } from '@/lib/datetime'
import { BIG, type Message, MessageBox, SlowHint } from './parts'
import { longDay, visitName } from './words'

interface ConfirmStepProps {
  visit: PortalVisit
  /** Moving to this time; without it the visit is cancelled. */
  newStart?: string
  /** The clinic has to agree first. */
  asks: boolean
  busy: boolean
  message: Message | null
  onConfirm: () => void
  onBack: () => void
}

export function ConfirmStep({ visit, newStart, asks, busy, message, onConfirm, onBack }: ConfirmStepProps) {
  const label = newStart
    ? asks ? 'Send my request' : 'Yes, move my visit'
    : asks ? 'Ask to cancel my visit' : 'Yes, cancel my visit'
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 rounded-2xl border bg-card p-5">
        <When label={newStart ? 'Your time now' : 'Your visit'} at={visit.starts_at} quiet={!!newStart} />
        {newStart && (
          <>
            <ArrowDownIcon className="size-6 text-muted-foreground" aria-hidden />
            <When label="New time" at={newStart} />
          </>
        )}
        <p className="border-t pt-3 text-muted-foreground">
          {visitName(visit)} with {visit.dentist}, {visit.branch}
        </p>
      </div>
      {asks && (
        <p className="leading-relaxed">
          <strong className="font-semibold">The clinic will confirm.</strong> Until then, your visit stays as it is.
        </p>
      )}
      {message && <MessageBox message={message} />}
      <div className="grid gap-3">
        <Button size="lg" variant={newStart ? 'default' : 'destructive'} className={BIG} disabled={busy} onClick={onConfirm}>
          {busy ? 'Please wait...' : label}
        </Button>
        <Button size="lg" variant="outline" className={BIG} disabled={busy} onClick={onBack}>
          {newStart ? 'Choose another time' : 'No, keep my visit'}
        </Button>
        <SlowHint busy={busy} />
      </div>
    </div>
  )
}

function When({ label, at, quiet }: { label: ReactNode; at: string; quiet?: boolean }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <p className={quiet ? 'text-lg' : 'text-2xl leading-tight font-semibold tracking-tight'}>
        {longDay(at)}
        <span className="block tabular-nums">{formatTime(at)}</span>
      </p>
    </div>
  )
}
