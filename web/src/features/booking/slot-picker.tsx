import { useState } from 'react'
import { errorMessage } from '@/api/client'
import { useChairs } from '@/api/clinic'
import { type Slot, useFreeSlots } from '@/api/schedule'
import { DatePicker, TimeInput } from '@/components/shared/date-time'
import { FormField } from '@/components/shared/form-field'
import { SlotChips } from '@/components/shared/slot-chips'
import { ErrorState, InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { addDays, addMinutes, formatDayTime, joinDateTime, nowText, todayText } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { findChair } from './find-chair'
import { SLOT_LIMIT, slotsToShow } from './slots'

interface SlotPickerProps {
  branchId: number
  dentistId: number
  patientId: number
  minutes: number
  /** When moving a visit, so it does not clash with itself. */
  ignoreVisitId?: number
  value: Slot | null
  onChange: (slot: Slot) => void
}

/** Free times for a dentist. The chair comes with the time; nobody has to choose one. */
export function SlotPicker({ branchId, dentistId, patientId, minutes, ignoreVisitId, value, onChange }: SlotPickerProps) {
  const [fromDay, setFromDay] = useState(todayText)
  const [typing, setTyping] = useState(false)
  const query = useFreeSlots({
    branch_id: branchId,
    dentist_id: dentistId,
    day: fromDay,
    days: 30,
    minutes,
    limit: SLOT_LIMIT,
  })
  const { shown, lastDay } = slotsToShow(query.data ?? [])

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker value={fromDay} onChange={setFromDay} min={todayText()} nearNames />
        <Button type="button" variant="ghost" aria-expanded={typing} onClick={() => setTyping(!typing)}>
          {typing ? 'Hide other time' : 'Type another time'}
        </Button>
      </div>
      {typing && (
        <OtherTime
          key={fromDay}
          day={fromDay}
          onChange={onChange}
          target={{ branch_id: branchId, dentist_id: dentistId, patient_id: patientId, ignore_visit_id: ignoreVisitId }}
          minutes={minutes}
        />
      )}
      {value && !shown.some((slot) => slot.starts_at === value.starts_at) && (
        <p className="text-sm">
          Chosen time: <span className="font-medium">{formatDayTime(value.starts_at)}</span>
        </p>
      )}
      {query.isError && !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <div role="status" aria-label="Loading free times" className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">
          No free times in the next 30 days. Check this dentist's working hours in Settings, or choose another dentist.
        </p>
      ) : (
        <div className={cn('grid gap-5 transition-opacity', query.isPlaceholderData && 'pointer-events-none opacity-50')}>
          <SlotChips slots={shown} value={value?.starts_at} onPick={onChange} />
          <Button type="button" variant="outline" onClick={() => setFromDay(addDays(lastDay!, 1))}>
            Show later days
          </Button>
        </div>
      )}
    </div>
  )
}

interface OtherTimeProps {
  day: string
  minutes: number
  target: { branch_id: number; dentist_id: number; patient_id: number; ignore_visit_id?: number }
  onChange: (slot: Slot) => void
}
/** Any time on the chosen day, for example outside working hours. */
function OtherTime({ day, minutes, target, onChange }: OtherTimeProps) {
  const chairs = useChairs(target.branch_id)
  const [clock, setClock] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function use() {
    if (!clock) return setProblem('Choose a time first.')
    const starts_at = joinDateTime(day, clock)
    if (starts_at < nowText()) return setProblem('That time has already passed.')
    const slot = { starts_at, ends_at: addMinutes(starts_at, minutes) }
    setProblem('')
    setBusy(true)
    try {
      const activeChairs = (chairs.data ?? []).filter((c) => c.active).map((c) => c.id)
      const chair_id = await findChair({ ...target, ...slot }, activeChairs)
      if (chair_id === null) setProblem('Every chair is taken at that time.')
      else onChange({ ...slot, chair_id })
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-3 rounded-lg bg-muted p-3">
      <FormField label="Start time">
        {(field) => (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <TimeInput {...field} value={clock} onChange={(e) => setClock(e.target.value)} />
            <Button type="button" variant="outline" disabled={busy || chairs.isPending} onClick={() => void use()}>
              {busy ? 'Checking...' : 'Use this time'}
            </Button>
          </div>
        )}
      </FormField>
      <InlineError>{problem}</InlineError>
    </div>
  )
}
