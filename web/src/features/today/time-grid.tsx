import { FirstAidKitIcon } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import type { Chair, WorkingHours } from '@/api/clinic'
import type { Visit } from '@/api/schedule'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { VISIT_STATUS } from '@/components/shared/status-badge'
import { StatusButtons } from '@/features/visits/status-buttons'
import { visitReason } from '@/features/visits/visit-text'
import { type DateText, dateOf, formatTime, formatTimeRange, minutesBetween } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { gridRange, minuteOf, type Placed, placeInLanes } from './day-layout'

const PX_PER_MINUTE = 1.8

interface TimeGridProps {
  day: DateText
  now: string
  branchId: number
  chairs: Chair[]
  hours: WorkingHours[]
  visits: Visit[]
  onOpen: (visitId: number) => void
}

/** One column per chair, time going down. Computers only. */
export function TimeGrid({ day, now, branchId, chairs, hours, visits, onOpen }: TimeGridProps) {
  const box = useRef<HTMLDivElement>(null)
  const [from, to] = gridRange(day, visits, hours, branchId)
  const columns = chairs.filter((c) => c.active || visits.some((v) => v.chair_id === c.id))
  const y = (minute: number) => (minute - from) * PX_PER_MINUTE
  const nowMinute = minuteOf(day, now)
  const showNow = dateOf(now) === day && nowMinute >= from && nowMinute <= to

  // Open at the current time, or at the first visit of another day.
  const firstMinute = showNow ? nowMinute - 60 : visits.length ? minuteOf(day, visits[0].starts_at) - 15 : from
  useEffect(() => {
    box.current?.scrollTo({ top: Math.max(0, (firstMinute - from) * PX_PER_MINUTE) })
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [day, from]) // not firstMinute: the grid must not jump while someone is reading it

  const hourMarks = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60)
  return (
    <div ref={box} className="relative h-[calc(100dvh-18rem)] min-h-112 overflow-auto rounded-lg border bg-card">
      <div className="grid min-w-fit" style={{ gridTemplateColumns: `4.75rem repeat(${columns.length}, minmax(15rem, 1fr))` }}>
        <div className="sticky top-0 left-0 z-20 border-r border-b bg-card" />
        {columns.map((chair) => (
          <h3 key={chair.id} className="sticky top-0 z-10 border-r border-b bg-card px-3 py-2.5 text-sm font-medium last:border-r-0">
            {chair.name}
          </h3>
        ))}

        <div className="sticky left-0 z-10 border-r bg-card" style={{ height: y(to) }}>
          {hourMarks.slice(0, -1).map((minute) => (
            <span key={minute} style={{ top: y(minute) + 4 }} className="absolute right-2 text-xs text-muted-foreground tabular-nums">
              {formatTime(`${String((minute / 60) % 24).padStart(2, '0')}:00`)}
            </span>
          ))}
        </div>
        {columns.map((chair) => (
          <div key={chair.id} className="relative border-r last:border-r-0">
            {hourMarks.slice(1, -1).map((minute) => (
              <div key={minute} style={{ top: y(minute) }} className="absolute inset-x-0 border-t" />
            ))}
            {placeInLanes(visits.filter((v) => v.chair_id === chair.id)).map((placed) => (
              <VisitBlock key={placed.visit.id} placed={placed} top={y(minuteOf(day, placed.visit.starts_at))} now={now} onOpen={onOpen} />
            ))}
            {showNow && (
              <div style={{ top: y(nowMinute) }} className="pointer-events-none absolute inset-x-0 z-[5] border-t-2 border-primary" />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function VisitBlock({ placed, top, now, onOpen }: { placed: Placed; top: number; now: string; onOpen: (id: number) => void }) {
  const { visit, lane, lanes } = placed
  const { label, icon: StatusIcon, color } = VISIT_STATUS[visit.status]
  const minutes = minutesBetween(visit.starts_at, visit.ends_at)
  const quiet = visit.status === 'completed' || visit.status === 'no_show'
  return (
    <div
      style={{
        top: top + 1,
        height: minutes * PX_PER_MINUTE - 2,
        left: `calc(${(lane / lanes) * 100}% + 4px)`,
        width: `calc(${100 / lanes}% - 8px)`,
        backgroundColor: `color-mix(in oklab, ${color} ${quiet ? 7 : 13}%, var(--card))`,
      }}
      className="absolute flex items-start justify-between gap-2 overflow-hidden rounded-md px-2.5 py-1 transition-shadow focus-within:ring-3 focus-within:ring-ring/50 hover:shadow-raised"
    >
      {/* Covers the whole block; the status buttons sit above it. */}
      <button
        type="button"
        onClick={() => onOpen(visit.id)}
        aria-label={`${visit.patient}, ${formatTimeRange(visit.starts_at, visit.ends_at)}, ${label}`}
        className="absolute inset-0 outline-none"
      />
      <div className="pointer-events-none relative min-w-0 text-xs">
        <p className={cn('flex items-center gap-1.5 text-sm font-medium', visit.status === 'no_show' && 'line-through')}>
          <StatusIcon weight="bold" className="size-4 shrink-0" style={{ color }} aria-hidden />
          <span className="truncate">{visit.patient}</span>
          {visit.medical_alerts && minutes < 40 && (
            // No room for the words in a short block: the red sign shows, the words are in the sheet.
            <span className="shrink-0 text-destructive" title={visit.medical_alerts}>
              <FirstAidKitIcon weight="fill" className="size-4.5" aria-hidden />
              <span className="sr-only">Medical alert: {visit.medical_alerts}</span>
            </span>
          )}
        </p>
        {minutes >= 25 && (
          <p className="truncate">
            <span style={{ color }} className="font-medium">
              {label}
            </span>
            <span className="text-muted-foreground">
              {' '}
              {formatTime(visit.starts_at)}, {visit.dentist}
            </span>
          </p>
        )}
        {minutes >= 40 && <MedicalAlert text={visit.medical_alerts} className="line-clamp-1" />}
        {minutes >= 60 && <p className="truncate text-muted-foreground">{visitReason(visit)}</p>}
      </div>
      {minutes >= 25 && lanes === 1 && (
        <StatusButtons visit={visit} now={now} size="sm" className="relative shrink-0 gap-1 *:h-8 *:px-2 *:text-xs" />
      )}
    </div>
  )
}
