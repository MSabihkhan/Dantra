import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { useSetVisitStatus, type Visit, type VisitStatus } from '@/api/schedule'
import { VISIT_STATUS } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { dateOf } from '@/lib/datetime'
import { cn } from '@/lib/utils'

type Step = Exclude<VisitStatus, 'booked' | 'cancelled'>

/** What can be tapped now, the most likely one first. Follows the status flow in the contract. */
// oxlint-disable-next-line react/only-export-components
export function nextSteps(visit: Pick<Visit, 'status' | 'starts_at'>, now: string): Step[] {
  if (visit.status === 'arrived') return ['completed']
  if (dateOf(visit.starts_at) > dateOf(now)) return visit.status === 'booked' ? ['confirmed'] : []
  if (visit.status === 'no_show') return ['arrived']
  if (visit.status !== 'booked' && visit.status !== 'confirmed') return []
  return visit.starts_at <= now ? ['arrived', 'no_show'] : ['arrived']
}

interface StatusButtonsProps {
  visit: Visit
  now: string
  className?: string
  size?: 'default' | 'sm'
}
/** One tap: Arrived, Done, No-show. */
export function StatusButtons({ visit, now, className, size = 'default' }: StatusButtonsProps) {
  const setStatus = useSetVisitStatus()
  const steps = nextSteps(visit, now)
  if (steps.length === 0) return null

  const save = (status: Step) =>
    setStatus.mutate(
      { id: visit.id, status },
      {
        onSuccess: () => toast.success(`${visit.patient}: ${VISIT_STATUS[status].label}`),
        onError: (error) => toast.error(errorMessage(error)),
      },
    )

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {steps.map((status, i) => {
        const { label, icon: IconPart } = VISIT_STATUS[status]
        return (
          <Button
            key={status}
            size={size}
            variant={i === 0 ? 'secondary' : 'outline'}
            disabled={setStatus.isPending}
            onClick={() => save(status)}
            aria-label={`${visit.patient}: ${label}`}
          >
            <IconPart className={i === 0 ? 'text-primary' : 'text-muted-foreground'} />
            {label}
          </Button>
        )
      })}
    </div>
  )
}
