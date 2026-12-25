import { ClockCounterClockwiseIcon, MapPinIcon, ToothIcon, UserIcon } from '@phosphor-icons/react'
import type { PortalHome, PortalVisit } from '@/api/portal'
import { Button } from '@/components/ui/button'
import { formatTime } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { BIG, CallButton, SlowHint } from './parts'
import { howSoon, longDay, longDayTime, visitName, visitOptions } from './words'

interface VisitCardProps {
  visit: PortalVisit
  home: PortalHome
  now: string
  /** The next visit: larger. */
  main?: boolean
  onMove: () => void
  onCancel: () => void
  onWithdraw: () => void
  withdrawing: boolean
}

export function VisitCard({ visit, home, now, main, onMove, onCancel, onWithdraw, withdrawing }: VisitCardProps) {
  const { move, cancel, note } = visitOptions(visit, home.settings, now)
  const address = home.clinic.branches.find((branch) => branch.name === visit.branch)?.address
  const phone = visit.branch_phone ?? home.clinic.branches.find((branch) => branch.phone)?.phone
  const canChange = move || cancel
  return (
    <article className={cn('grid gap-5 rounded-2xl border bg-card p-5', main && 'shadow-raised sm:p-6')}>
      <div>
        <p className="font-medium text-primary">{visit.status === 'arrived' ? 'You are at the clinic' : howSoon(visit.starts_at)}</p>
        <h3 className={cn('mt-1 font-semibold tracking-tight text-balance', main ? 'text-2xl leading-tight min-[360px]:text-[1.75rem]' : 'text-xl')}>
          {longDay(visit.starts_at)}
        </h3>
        <p className={cn('font-semibold tracking-tight tabular-nums', main ? 'text-2xl leading-tight min-[360px]:text-[1.75rem]' : 'text-xl')}>
          {formatTime(visit.starts_at)}
        </p>
      </div>

      <ul className="grid gap-3">
        <li className="flex gap-3">
          <ToothIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 break-words">{visitName(visit)}</span>
        </li>
        <li className="flex gap-3">
          <UserIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 break-words">{visit.dentist}</span>
        </li>
        <li className="flex gap-3">
          <MapPinIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 break-words">
            {visit.branch}
            {address && <span className="block text-muted-foreground">{address}</span>}
          </span>
        </li>
      </ul>

      {visit.request && (
        <div className="grid gap-3 rounded-xl bg-muted p-4">
          <div className="flex gap-3">
            <ClockCounterClockwiseIcon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
            <div>
              <p className="font-semibold">Waiting for the clinic</p>
              <p className="mt-1">
                {visit.request.kind === 'cancel'
                  ? 'You asked to cancel this visit.'
                  : visit.request.wanted_start
                    ? `You asked to move this visit to ${longDayTime(visit.request.wanted_start)}.`
                    : 'You asked to move this visit.'}{' '}
                The clinic will confirm. Until then, this visit stays as it is.
              </p>
            </div>
          </div>
          <Button size="lg" variant="outline" className={BIG} disabled={withdrawing} onClick={onWithdraw}>
            {withdrawing ? 'Please wait...' : 'Take back my request'}
          </Button>
          <SlowHint busy={withdrawing} />
        </div>
      )}

      <div className="grid gap-3">
        {canChange && (
          <div className="grid gap-3 min-[360px]:grid-flow-col min-[360px]:auto-cols-fr">
            {move && (
              <Button size="lg" variant={main ? 'default' : 'outline'} className={BIG} onClick={onMove}>
                Move visit
              </Button>
            )}
            {cancel && (
              <Button size="lg" variant="outline" className={BIG} onClick={onCancel}>
                Cancel visit
              </Button>
            )}
          </div>
        )}
        {note && <p className={cn('leading-relaxed', canChange && 'text-muted-foreground')}>{note}</p>}
        {(main || !canChange) && (
          <CallButton phone={phone} name={visit.branch} variant={canChange || visit.request || !note ? 'outline' : 'default'} />
        )}
      </div>
    </article>
  )
}
