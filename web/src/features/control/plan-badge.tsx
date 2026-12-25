import { CheckCircleIcon, ClockIcon, PauseCircleIcon, WarningCircleIcon } from '@phosphor-icons/react'
import type { ClinicRow } from '@/api/control'
import { todayText } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { endsSoon } from './plan'

const LOOK = {
  active: { label: 'Active', icon: CheckCircleIcon, color: 'text-primary bg-primary/10' },
  soon: { label: 'Ends soon', icon: ClockIcon, color: 'text-warning bg-warning/10' },
  grace: { label: 'Extra days', icon: WarningCircleIcon, color: 'text-warning bg-warning/10' },
  read_only: { label: 'View only', icon: PauseCircleIcon, color: 'text-destructive bg-destructive/10' },
}

export function PlanBadge({ clinic }: { clinic: ClinicRow }) {
  const { label, icon: IconPart, color } = LOOK[endsSoon(clinic, todayText()) ? 'soon' : clinic.status]
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 justify-self-start rounded-md px-2 py-0.5 text-xs font-medium', color)}>
      <IconPart className="size-3.5" weight="bold" aria-hidden />
      {label}
    </span>
  )
}
