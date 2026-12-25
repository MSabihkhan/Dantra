import { CalendarBlankIcon, CaretDownIcon, PersonSimpleWalkIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMe } from '@/api/auth'
import { useChairs, useWorkingHours } from '@/api/clinic'
import { useDaySchedule, type Visit } from '@/api/schedule'
import { useBranch } from '@/app/branch'
import { Segmented } from '@/components/shared/choices'
import { DaySwitcher } from '@/components/shared/date-time'
import { NativeSelect } from '@/components/shared/form-field'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ListSkeleton, QueryView } from '@/components/shared/states'
import { BlurFade } from '@/components/ui/blur-fade'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SetupCard } from '@/features/setup/setup-card'
import { VisitSheet } from '@/features/visits/visit-sheet'
import { useIsPhone } from '@/hooks/use-media'
import { useNow } from '@/hooks/use-now'
import { dateOf, formatDay, formatDayNear } from '@/lib/datetime'
import { can } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { Agenda } from './agenda'
import { AttentionStrip } from './attention-strip'
import { TimeGrid } from './time-grid'

/** /?day=2026-01-04 opens a day, &visit=12 opens a visit. The phone's Back button closes it. */
export default function TodayPage() {
  const me = useMe()
  const now = useNow()
  const { branch, branches, setBranch } = useBranch()
  const [params, setParams] = useSearchParams()
  const [whose, setWhose] = useState<'mine' | 'all'>(me.role === 'dentist' && me.takes_patients ? 'mine' : 'all')
  const today = dateOf(now)
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('day') ?? '') ? params.get('day')! : today
  const visitId = Number(params.get('visit')) || null
  const schedule = useDaySchedule(branch.id, day)

  function change(key: 'day' | 'visit', value: string | null, replace = true) {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace, preventScrollReset: true })
  }

  const pick = (visits: Visit[]) => (whose === 'mine' ? visits.filter((v) => v.dentist_id === me.staff_id) : visits)
  const counted = schedule.data && pick(schedule.data).filter((v) => v.status !== 'cancelled')
  const name = formatDayNear(day)

  return (
    <>
      <PageHeader
        title={name}
        subtitle={
          <>
            {name === formatDay(day) ? '' : `${formatDay(day)}. `}
            {counted && `${counted.length} ${counted.length === 1 ? 'visit' : 'visits'}, ${counted.filter((v) => v.status === 'completed').length} done`}
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link to="/new?walkin=1">
              <PersonSimpleWalkIcon />
              Walk-in
            </Link>
          </Button>
        }
      />
      {can(me.role, 'settings.manage') && <SetupCard />}
      <AttentionStrip />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="max-md:w-full">
          <DaySwitcher value={day} onChange={(next) => change('day', next === today ? null : next)} />
        </div>
        {me.takes_patients && (
          <Segmented
            label="Whose visits"
            className="max-md:flex-1"
            value={whose}
            onChange={setWhose}
            options={[
              { value: 'mine', label: 'My visits' },
              { value: 'all', label: 'Everyone' },
            ]}
          />
        )}
        {branches.length > 1 && (
          <div className="max-md:flex-1 md:ml-auto md:min-w-44">
            <NativeSelect aria-label="Branch" value={branch.id} onChange={(e) => setBranch(Number(e.target.value))}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      <QueryView query={schedule} skeleton={<DaySkeleton />}>
        {(visits) => (
          <BlurFade key={`${branch.id}/${day}`} className={cn('transition-opacity', schedule.isRefetchError && 'opacity-80')}>
            <DayView day={day} now={now} branchId={branch.id} visits={pick(visits)} onOpen={(id) => change('visit', String(id), false)} />
          </BlurFade>
        )}
      </QueryView>
      {visitId && <VisitSheet visitId={visitId} onClose={() => change('visit', null)} />}
    </>
  )
}

function DaySkeleton() {
  return (
    <>
      <div className="md:hidden">
        <ListSkeleton rows={6} />
      </div>
      <Skeleton className="hidden h-[calc(100dvh-18rem)] min-h-112 md:block" />
    </>
  )
}

interface DayViewProps {
  day: string
  now: string
  branchId: number
  visits: Visit[]
  onOpen: (visitId: number) => void
}
function DayView({ day, now, branchId, visits, onOpen }: DayViewProps) {
  const isPhone = useIsPhone()
  const chairs = useChairs(branchId)
  const hours = useWorkingHours()
  const [showCancelled, setShowCancelled] = useState(false)
  const active = visits.filter((v) => v.status !== 'cancelled')
  const cancelled = visits.filter((v) => v.status === 'cancelled')
  const list = { day, now, onOpen }

  return (
    <>
      {active.length === 0 ? (
        <EmptyState
          icon={CalendarBlankIcon}
          title="No visits on this day"
          text={day >= dateOf(now) ? 'Book the first one.' : undefined}
          action={
            day >= dateOf(now) && (
              <Button asChild>
                <Link to="/new">New booking</Link>
              </Button>
            )
          }
        />
      ) : isPhone ? (
        <Agenda {...list} visits={active} />
      ) : (

        <QueryView query={chairs} skeleton={<Skeleton className="h-96" />}>
          {(allChairs) => <TimeGrid {...list} branchId={branchId} chairs={allChairs} hours={hours.data ?? []} visits={active} />}
        </QueryView>
      )}
      {cancelled.length > 0 && (
        <div className="mt-3">
          <Button variant="ghost" aria-expanded={showCancelled} onClick={() => setShowCancelled(!showCancelled)}>
            {cancelled.length} cancelled
            <CaretDownIcon className={cn('transition-transform', showCancelled && 'rotate-180')} />
          </Button>
          {showCancelled && <Agenda {...list} now="" visits={cancelled} />}
        </div>
      )}
    </>
  )
}
