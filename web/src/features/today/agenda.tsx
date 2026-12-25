import { AnimatePresence, motion } from 'motion/react'
import type { Visit } from '@/api/schedule'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { StatusBadge } from '@/components/shared/status-badge'
import { StatusButtons } from '@/features/visits/status-buttons'
import { visitReason } from '@/features/visits/visit-text'
import { type DateText, dateOf, formatMinutes, formatTime, minutesBetween } from '@/lib/datetime'
import { cn } from '@/lib/utils'

interface AgendaProps {
  day: DateText
  now: string
  visits: Visit[]
  onOpen: (visitId: number) => void
}

/** The day as one list. Phones, and the cancelled visits everywhere. */
export function Agenda({ day, now, visits, onOpen }: AgendaProps) {
  // The now-line goes before the first visit that has not started yet.
  const isToday = dateOf(now) === day
  const nextIndex = visits.findIndex((v) => v.starts_at > now)
  const nowLine = isToday && <NowLine key="now" now={now} />
  return (
    <ul className="-mx-4 border-y bg-card md:mx-0 md:rounded-lg md:border">
      <AnimatePresence initial={false}>
        {visits.flatMap((visit, i) => [
            i === nextIndex && nowLine,
            <motion.li
              key={visit.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="border-b px-4 last:border-b-0"
            >
              <AgendaRow visit={visit} now={now} onOpen={onOpen} />
            </motion.li>,
        ])}
      </AnimatePresence>
      {nextIndex === -1 && nowLine}
    </ul>
  )
}

const NowLine = ({ now }: { now: string }) => (
  <li className="flex items-center gap-2 border-b bg-accent px-4 py-1 text-xs font-medium text-accent-foreground tabular-nums">
    <span className="size-1.5 rounded-full bg-primary" aria-hidden />
    Now, {formatTime(now)}
  </li>
)

function AgendaRow({ visit, now, onOpen }: { visit: Visit; now: string; onOpen: (id: number) => void }) {
  const over = visit.status === 'completed' || visit.status === 'cancelled' || visit.status === 'no_show'
  return (
    <div className="py-3">
      <button
        type="button"
        onClick={() => onOpen(visit.id)}
        className="grid w-full grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-70"
      >
        <span className={cn('text-sm font-medium tabular-nums', over && 'text-muted-foreground')}>
          {formatTime(visit.starts_at)}
          <span className="block text-xs font-normal text-muted-foreground">
            {formatMinutes(minutesBetween(visit.starts_at, visit.ends_at))}
          </span>
        </span>
        <span className="min-w-0">
          <span className="flex items-start justify-between gap-2">
            <span className={cn('font-medium', over && 'text-muted-foreground')}>{visit.patient}</span>
            <StatusBadge status={visit.status} />
          </span>
          <span className="block truncate text-sm">{visitReason(visit)}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {visit.dentist}, {visit.chair}
          </span>
        </span>
      </button>
      <div className="pl-20">
        <MedicalAlert text={visit.medical_alerts} className="mt-1" />
        <StatusButtons visit={visit} now={now} className="mt-2" />
      </div>
    </div>
  )
}
