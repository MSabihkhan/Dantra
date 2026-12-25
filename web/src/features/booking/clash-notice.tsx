import { useState } from 'react'
import { errorMessage, hasCode } from '@/api/client'
import { type Slot, useFreeSlots } from '@/api/schedule'
import { ChoiceChip } from '@/components/shared/choices'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { dateOf, formatDayTime } from '@/lib/datetime'
import { SLOT_LIMIT } from './slots'

interface ClashNoticeProps {
  /** What the server said, or our own words. */
  problem: unknown
  branchId: number
  dentistId: number
  minutes: number
  /** The time that did not work. Suggestions come after it. */
  after: string
  onPick: (slot: Slot) => void
  /** Sends the same booking again with the written reason. Must throw if it fails. Leave out when that is not possible. */
  onBookAnyway?: (reason: string) => Promise<unknown>
}

/** Says why the time did not work and what to do next. */
export function ClashNotice({ problem, branchId, dentistId, minutes, after, onPick, onBookAnyway }: ClashNoticeProps) {
  const [asking, setAsking] = useState(false)
  const isTimeProblem =
    typeof problem === 'string' ||
    hasCode(problem, 'chair_clash', 'patient_clash', 'dentist_clash', 'outside_hours', 'time_off')
  const next = useFreeSlots(
    { branch_id: branchId, dentist_id: dentistId, day: dateOf(after), days: 30, minutes, limit: SLOT_LIMIT },
    isTimeProblem,
  )
  const suggestions = next.data?.filter((slot) => slot.starts_at > after).slice(0, 3) ?? []
  // Only these two rules may be broken, and only with a reason. Chairs and patients can never be double-booked.
  const canOverride = onBookAnyway && hasCode(problem, 'dentist_clash', 'outside_hours')

  return (
    <div className="grid gap-3">
      <InlineError>{typeof problem === 'string' ? problem : errorMessage(problem)}</InlineError>
      {isTimeProblem && suggestions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">Next free times</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((slot) => (
              <ChoiceChip key={slot.starts_at} selected={false} onClick={() => onPick(slot)}>
                {formatDayTime(slot.starts_at)}
              </ChoiceChip>
            ))}
          </div>
        </div>
      )}
      {canOverride && (
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setAsking(true)}>
          Book anyway
        </Button>
      )}
      {onBookAnyway && (
        <ConfirmSheet
          open={asking}
          onOpenChange={setAsking}
          title="Book anyway?"
          description={errorMessage(problem)}
          reasonLabel="Reason, for example: emergency, bad pain"
          confirmLabel="Book anyway"
          onConfirm={onBookAnyway}
        />
      )}
    </div>
  )
}
