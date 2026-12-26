import {
  BellRingingIcon,
  CaretRightIcon,
  ClockCounterClockwiseIcon,
  type Icon,
  StethoscopeIcon,
  SwapIcon,
} from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { useApiMutation } from '@/api/hooks'
import { type CheckupToAssign, useCheckupsToAssign } from '@/api/jobs'
import {
  scheduleApi,
  useChangeRequests,
  useReminders,
  useSetVisitStatus,
  useUnmarkedVisits,
  type VisitContact,
} from '@/api/schedule'
import { AddTreatmentSheet } from '@/components/shared/add-treatment-sheet'
import { Phone } from '@/components/shared/phone'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState } from '@/components/shared/states'
import { BlurFade } from '@/components/ui/blur-fade'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { aboutMessage, reminderMessage } from '@/features/visits/visit-text'
import { addDays, formatDay, formatDayTime, formatTime, todayText } from '@/lib/datetime'
import { cn } from '@/lib/utils'

type Open = 'unmarked' | 'assign' | 'reminders' | null

/** Things someone at the desk should do now. Shows nothing when all is done. */
export function AttentionStrip() {
  const navigate = useNavigate()
  const [open, setOpen] = useState<Open>(null)
  const tomorrow = addDays(todayText(), 1)
  const unmarked = useUnmarkedVisits()
  const toAssign = useCheckupsToAssign(addDays(todayText(), -90))
  const reminders = useReminders(tomorrow)
  const requests = useChangeRequests()

  const items = [
    { icon: SwapIcon, count: requests.data?.length, label: 'change requests', one: 'change request', onClick: () => void navigate('/requests') },
    { icon: ClockCounterClockwiseIcon, count: unmarked.data?.length, label: 'visits not marked', one: 'visit not marked', onClick: () => setOpen('unmarked') },
    { icon: StethoscopeIcon, count: toAssign.data?.length, label: 'need a treatment', one: 'needs a treatment', onClick: () => setOpen('assign') },
    { icon: BellRingingIcon, count: reminders.data?.length, label: 'to remind for tomorrow', one: 'to remind for tomorrow', highlight: true, onClick: () => setOpen('reminders') },
  ].filter((item) => item.count)

  // Hold the space while loading, so the list below does not jump under someone's thumb.
  const loading = [unmarked, toAssign, reminders, requests].some((query) => query.isPending)

  const close = (isOpen: boolean) => !isOpen && setOpen(null)
  return (
    <>
      {loading ? (
        <div className="mb-4 grid grid-cols-2 gap-2 md:flex" aria-hidden>
          <Skeleton className="h-12 md:h-10 md:w-48" />
          <Skeleton className="h-12 md:h-10 md:w-48" />
        </div>
      ) : items.length > 0 && (
        <BlurFade className="mb-4">
          <ul aria-label="Needs attention" className="grid gap-2 min-[360px]:grid-cols-2 md:flex md:flex-wrap">
            {items.map(({ icon, count, label, one, highlight, onClick }) => (
              <li key={label} className="last:odd:col-span-full">
                <StripButton icon={icon} count={count!} label={count === 1 ? one : label} highlight={highlight} onClick={onClick} />
              </li>
            ))}
          </ul>
        </BlurFade>
      )}

      <ResponsiveSheet open={open === 'unmarked'} onOpenChange={close} title="Visits not marked" description="Did these patients come?">
        <Rows rows={unmarked.data}>{(visit) => <UnmarkedRow visit={visit} />}</Rows>
      </ResponsiveSheet>
      <ResponsiveSheet
        open={open === 'assign'}
        onOpenChange={close}
        title="Checkup done, needs a treatment"
        description="Add the treatment the dentist advised, then book it."
      >
        <Rows rows={toAssign.data}>{(checkup) => <AssignRow checkup={checkup} />}</Rows>
      </ResponsiveSheet>
      <ResponsiveSheet
        open={open === 'reminders'}
        onOpenChange={close}
        title="Remind for tomorrow"
        description={`${formatDay(tomorrow)}. Call or message, then mark as confirmed.`}
      >
        <Rows rows={reminders.data}>{(visit) => <ReminderRow visit={visit} />}</Rows>
      </ResponsiveSheet>
    </>
  )
}

interface StripButtonProps {
  icon: Icon
  count: number
  label: string
  highlight?: boolean
  onClick: () => void
}
function StripButton({ icon: IconPart, count, label, highlight, onClick }: StripButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-12 w-full items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-left text-sm transition-[border-color,transform] outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98] md:min-h-10',
        highlight && 'border-transparent bg-highlight text-highlight-foreground',
      )}
    >
      <IconPart className={cn('size-5 shrink-0', !highlight && 'text-warning')} aria-hidden />
      <span className="flex-1 leading-tight">
        <span className="font-semibold tabular-nums">{count}</span> {label}
      </span>
      <CaretRightIcon className={cn('size-3.5 shrink-0', !highlight && 'text-muted-foreground')} aria-hidden />
    </button>
  )
}

function Rows<T extends { id: number }>({ rows, children }: { rows?: T[]; children: (row: T) => ReactNode }) {
  if (!rows?.length) return <EmptyState title="All done" />
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={row.id} className="grid gap-3 py-4 first:pt-0">
          {children(row)}
        </li>
      ))}
    </ul>
  )
}

const onError = (error: unknown) => toast.error(errorMessage(error))

/** The list does not say if the patient was already marked arrived, so look first. */
async function markCame(id: number) {
  const visit = await scheduleApi.visit(id)
  if (visit.status !== 'arrived') await scheduleApi.setStatus({ id, status: 'arrived' })
  return scheduleApi.setStatus({ id, status: 'completed' })
}

function UnmarkedRow({ visit }: { visit: VisitContact }) {
  const me = useMe()
  const came = useApiMutation(markCame)
  const setStatus = useSetVisitStatus()
  const busy = came.isPending || setStatus.isPending
  return (
    <>
      <div>
        <p className="font-medium">{visit.full_name}</p>
        <p className="text-sm text-muted-foreground">{formatDayTime(visit.starts_at)}</p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => came.mutate(visit.id, { onError })}>
          Came, done
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={busy}
          onClick={() => setStatus.mutate({ id: visit.id, status: 'no_show' }, { onError })}
        >
          No-show
        </Button>
        <Phone
          phone={visit.phone}
          name={visit.full_name}
          variant="icons"
          message={aboutMessage({ name: visit.full_name, clinic: me.clinic.name, startsAt: visit.starts_at })}
        />
      </div>
    </>
  )
}

function ReminderRow({ visit }: { visit: VisitContact }) {
  const me = useMe()
  const setStatus = useSetVisitStatus()
  return (
    <>
      <div>
        <p className="font-medium">{visit.full_name}</p>
        <p className="text-sm text-muted-foreground">{formatTime(visit.starts_at)}</p>
      </div>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          disabled={setStatus.isPending}
          onClick={() => setStatus.mutate({ id: visit.id, status: 'confirmed' }, { onError })}
        >
          Confirmed
        </Button>
        <Phone
          phone={visit.phone}
          name={visit.full_name}
          variant="icons"
          message={reminderMessage({ name: visit.full_name, clinic: me.clinic.name, startsAt: visit.starts_at })}
        />
      </div>
    </>
  )
}

function AssignRow({ checkup }: { checkup: CheckupToAssign }) {
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="text-sm">
        <p className="text-base font-medium">{checkup.full_name}</p>
        <p className="text-muted-foreground">
          {formatDayTime(checkup.starts_at)}, {checkup.dentist}
        </p>
        <p className="mt-1">{checkup.complaint}</p>
        {checkup.notes && <p className="mt-1 whitespace-pre-wrap">Advice: {checkup.notes}</p>}
      </div>
      <Button variant="secondary" onClick={() => setAdding(true)}>
        Add treatment
      </Button>
      <AddTreatmentSheet
        open={adding}
        onOpenChange={setAdding}
        patient={{ id: checkup.patient_id, full_name: checkup.full_name }}
        checkupId={checkup.id}
        advice={checkup.notes}
        onAdded={(job) => void navigate(`/new?patient=${checkup.patient_id}&job=${job.id}`)}
      />
    </>
  )
}
