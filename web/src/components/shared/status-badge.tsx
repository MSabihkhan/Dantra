import {
  CalendarBlankIcon,
  CheckCircleIcon,
  type Icon,
  PhoneCallIcon,
  ProhibitIcon,
  UserCheckIcon,
  UserMinusIcon,
} from '@phosphor-icons/react'
import type { VisitStatus } from '@/api/schedule'
import { cn } from '@/lib/utils'

/** Colour, icon and words for each visit status. Never use the colour alone. */
// oxlint-disable-next-line react/only-export-components
export const VISIT_STATUS: Record<VisitStatus, { label: string; icon: Icon; color: string }> = {
  booked: { label: 'Booked', icon: CalendarBlankIcon, color: 'var(--status-booked)' },
  confirmed: { label: 'Confirmed', icon: PhoneCallIcon, color: 'var(--status-confirmed)' },
  arrived: { label: 'Arrived', icon: UserCheckIcon, color: 'var(--status-arrived)' },
  completed: { label: 'Done', icon: CheckCircleIcon, color: 'var(--status-completed)' },
  no_show: { label: 'No-show', icon: UserMinusIcon, color: 'var(--status-no-show)' },
  cancelled: { label: 'Cancelled', icon: ProhibitIcon, color: 'var(--status-cancelled)' },
}

export function StatusBadge({ status, className }: { status: VisitStatus; className?: string }) {
  const { label, icon: IconPart, color } = VISIT_STATUS[status]
  return (
    <span
      style={{ color, backgroundColor: `color-mix(in oklch, ${color} 11%, transparent)` }}
      className={cn('inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', className)}
    >
      <IconPart className="size-3.5" weight="bold" aria-hidden />
      {label}
    </span>
  )
}
