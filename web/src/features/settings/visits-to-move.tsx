import { CheckCircleIcon } from '@phosphor-icons/react'
import { useQueries } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useMe } from '@/api/auth'
import { type TimeOff, useBranches } from '@/api/clinic'
import { scheduleApi, scheduleKeys, type Visit } from '@/api/schedule'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { Phone } from '@/components/shared/phone'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { MoveSheet } from '@/features/booking/move-sheet'
import { useReadOnly } from '@/hooks/use-read-only'
import { addDays, dateOf, formatDay, formatDayTime, formatTime, todayText } from '@/lib/datetime'
import { isHit } from './day-off'

const MOST_DAYS = 31

function daysOf(off: Pick<TimeOff, 'starts_at' | 'ends_at'>): string[] {
  const today = todayText()
  const days: string[] = []
  for (let day = dateOf(off.starts_at) < today ? today : dateOf(off.starts_at); `${day} 00:00` < off.ends_at; day = addDays(day, 1)) days.push(day)
  return days
}

interface VisitsToMoveProps {
  off: Omit<TimeOff, 'id' | 'reason'>
  /** The days that have such visits, when they are known. Otherwise every day of the time off is looked at. */
  days?: string[]
}
/**
 * Booked visits that fall in the time off, each with call and move. The API gives
 * this list only once, when the time off is saved, so it is read from the calendar:
 * it can be opened again later, and a moved visit leaves it by itself.
 */
export function VisitsToMove({ off, days: knownDays }: VisitsToMoveProps) {
  const me = useMe()
  const readOnly = useReadOnly()
  const branches = useBranches()
  const [moving, setMoving] = useState<Visit | null>(null)
  const allDays = knownDays ?? daysOf(off)
  const days = allDays.slice(0, MOST_DAYS)
  const branchIds = off.branch_id ? [off.branch_id] : (branches.data ?? []).map((b) => b.id)
  const calendars = useQueries({
    queries: branchIds.flatMap((branchId) =>
      days.map((day) => ({ queryKey: scheduleKeys.day(branchId, day), queryFn: () => scheduleApi.day(branchId, day) })),
    ),
  })
  const failed = calendars.find((query) => query.isError && !query.data)
  const visits = calendars
    .flatMap((query) => query.data ?? [])
    .filter((visit) => isHit(visit, off))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  if (failed) return <ErrorState error={failed.error} onRetry={() => calendars.forEach((query) => query.isError && void query.refetch())} />
  if (branches.isPending || calendars.some((query) => query.isPending)) return <ListSkeleton rows={3} />
  return (
    <>
      {visits.length === 0 ? (
        <EmptyState icon={CheckCircleIcon} title="No visits to move" text="Nobody is booked in this time." />
      ) : (
        <ul className="divide-y">
          <AnimatePresence initial={false}>
            {visits.map((visit) => (
              <motion.li key={visit.id} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.18 }} className="grid gap-3 py-4 first:pt-0">
                <div>
                  <p className="font-medium">{visit.patient}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDayTime(visit.starts_at)}, {visit.dentist}
                  </p>
                  <MedicalAlert text={visit.medical_alerts} className="mt-1" />
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" className="flex-1" disabled={readOnly} onClick={() => setMoving(visit)}>
                    Move
                  </Button>
                  <Phone
                    phone={visit.phone}
                    name={visit.patient}
                    variant="icons"
                    message={`Assalam o Alaikum ${visit.patient.split(' ')[0]}, we need to change your visit at ${me.clinic.name} on ${formatDay(visit.starts_at)} at ${formatTime(visit.starts_at)}. Which other time suits you?`}
                  />
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {allDays.length > MOST_DAYS && (
        <p className="py-3 text-sm text-muted-foreground">This shows visits until {formatDay(days[days.length - 1])}. Look again later for the rest.</p>
      )}
      {moving && <MoveSheet visit={moving} onClose={() => setMoving(null)} />}
    </>
  )
}
