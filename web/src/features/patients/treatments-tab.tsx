import { CalendarPlusIcon, CheckCircleIcon, DotsThreeIcon, PercentIcon, PlusIcon, ProhibitIcon, ToothIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { type Job, useCancelJob, useCheckupsToAssign, useCompleteJob, useSetDiscount } from '@/api/jobs'
import { type Patient, usePatientJobs, usePatientVisits } from '@/api/patients'
import { AddTreatmentSheet } from '@/components/shared/add-treatment-sheet'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState, InlineError, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useReadOnly } from '@/hooks/use-read-only'
import { addDays, todayText } from '@/lib/datetime'
import { formatMoney, parseMoney } from '@/lib/money'
import { can } from '@/lib/permissions'
import { Balance } from './balance'

const RECENT_DAYS = 90
const jobName = (job: Job) => (job.tooth ? `${job.procedure}, tooth ${job.tooth}` : job.procedure)

type Action = { kind: 'finish' | 'cancel' | 'discount'; job: Job }

export function TreatmentsTab({ patient }: { patient: Patient }) {
  const navigate = useNavigate()
  const readOnly = useReadOnly()
  const jobs = usePatientJobs(patient.id)
  const visits = usePatientVisits(patient.id)
  const since = addDays(todayText(), -RECENT_DAYS)
  const toAssign = useCheckupsToAssign(since)
  const complete = useCompleteJob()
  const cancel = useCancelJob()
  const [adding, setAdding] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const close = () => setAction(null)

  // One checkup can lead to several treatments, so any recent finished one counts, not only an unassigned one.
  const checkup = visits.data?.find((v) => v.kind === 'checkup' && v.status === 'completed' && v.starts_at >= since)
  const advice = toAssign.data?.find((c) => c.id === checkup?.id)?.notes ?? checkup?.notes

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button variant="outline" className="max-md:w-full" disabled={readOnly || visits.isPending} onClick={() => setAdding(true)}>
          <PlusIcon />
          Add treatment
        </Button>
      </div>
      <QueryView
        query={jobs}
        skeleton={<ListSkeleton rows={3} />}
        empty={<EmptyState icon={ToothIcon} title="No treatments yet" text="Add what the dentist advised after the checkup." />}
      >
        {(list) => {
          const open = list.filter((job) => job.status === 'open')
          const closed = list.filter((job) => job.status !== 'open').reverse()
          return (
            <div className="grid gap-6">
              {open.length > 0 && <JobList title="Open" jobs={open} patientId={patient.id} onAction={setAction} />}
              {closed.length > 0 && <JobList title="Finished" jobs={closed} patientId={patient.id} onAction={setAction} />}
            </div>
          )
        }}
      </QueryView>

      <AddTreatmentSheet
        open={adding}
        onOpenChange={setAdding}
        patient={patient}
        checkupId={checkup?.id}
        advice={advice}
        onAdded={(job) =>
          toast.success(`${job.procedure} added`, {
            action: { label: 'Book it', onClick: () => void navigate(`/new?patient=${patient.id}&job=${job.id}`) },
          })
        }
      />
      <ConfirmSheet
        open={action?.kind === 'finish'}
        onOpenChange={close}
        title="Mark as finished?"
        description={action && `${jobName(action.job)}. No more visits can be booked for it.`}
        confirmLabel="Mark finished"
        onConfirm={async () => {
          await complete.mutateAsync(action!.job.id)
          toast.success('Treatment finished')
        }}
      />
      <ConfirmSheet
        open={action?.kind === 'cancel'}
        onOpenChange={close}
        title="Cancel this treatment?"
        description={
          action && `${jobName(action.job)}. The patient no longer owes money for it. Anything already paid can be refunded by the owner.`
        }
        confirmLabel="Cancel treatment"
        destructive
        onConfirm={async () => {
          await cancel.mutateAsync(action!.job.id)
          toast.success('Treatment cancelled')
        }}
      />
      {action?.kind === 'discount' && <DiscountSheet job={action.job} onClose={close} />}
    </>
  )
}

interface JobListProps {
  title: string
  jobs: Job[]
  patientId: number
  onAction: (action: Action) => void
}
function JobList({ title, jobs, patientId, onAction }: JobListProps) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="-mx-4 divide-y border-y bg-card md:mx-0 md:rounded-lg md:border">
        {jobs.map((job) => (
          <JobRow key={job.id} job={job} patientId={patientId} onAction={onAction} />
        ))}
      </ul>
    </section>
  )
}

function JobRow({ job, patientId, onAction }: { job: Job; patientId: number; onAction: (action: Action) => void }) {
  const me = useMe()
  const readOnly = useReadOnly()
  const isOpen = job.status === 'open'
  const canFinish = isOpen && can(me.role, 'clinical.write')
  const canDiscount = job.status !== 'cancelled' && can(me.role, 'discount.set')
  const planned = Math.max(job.planned_sessions, job.sessions_done)

  return (
    <li className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-6">
      <div className="min-w-0">
        <p className="font-medium">
          {job.procedure}
          {job.tooth && <span className="font-normal text-muted-foreground"> tooth {job.tooth}</span>}
        </p>
        <p className="text-sm text-muted-foreground">{job.dentist ?? 'Any dentist'}</p>
      </div>
      <div className="text-sm">
        {job.status === 'cancelled' ? (
          <span className="text-muted-foreground">Cancelled</span>
        ) : (
          <>
            <p className="tabular-nums">
              {job.sessions_done} of {planned} {planned === 1 ? 'visit' : 'visits'}
              {job.status === 'done' && ', finished'}
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className="h-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out-soft"
                style={{ transform: `scaleX(${job.sessions_done / planned})` }}
              />
            </div>
          </>
        )}
      </div>
      <div className="text-sm md:text-right">
        <p>
          <Balance amount={job.balance} />
        </p>
        <p className="text-muted-foreground tabular-nums">
          Price {formatMoney(job.agreed_price - job.discount)}
          {job.discount > 0 && `, ${formatMoney(job.discount)} off`}
        </p>
      </div>
      {(isOpen || canDiscount) && (
        <div className="flex gap-2 md:w-40 md:justify-end">
          {isOpen && !readOnly && (
            <Button asChild variant="secondary" className="max-md:flex-1">
              <Link to={`/new?patient=${patientId}&job=${job.id}`}>
                <CalendarPlusIcon className="text-primary" />
                Book
              </Link>
            </Button>
          )}
          {(canFinish || canDiscount) && !readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label={`More for ${jobName(job)}`}>
                  <DotsThreeIcon weight="bold" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 *:min-h-11 *:gap-2.5 *:px-3">
                {canFinish && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: 'finish', job })}>
                    <CheckCircleIcon />
                    Mark finished
                  </DropdownMenuItem>
                )}
                {canDiscount && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: 'discount', job })}>
                    <PercentIcon />
                    Change discount
                  </DropdownMenuItem>
                )}
                {canFinish && (
                  <DropdownMenuItem variant="destructive" onSelect={() => onAction({ kind: 'cancel', job })}>
                    <ProhibitIcon />
                    Cancel treatment
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
    </li>
  )
}

function DiscountSheet({ job, onClose }: { job: Job; onClose: () => void }) {
  const save = useSetDiscount()
  const [text, setText] = useState(job.discount ? String(job.discount) : '')
  const [problem, setProblem] = useState('')
  const discount = text.trim() ? parseMoney(text) : 0

  async function submit() {
    if (discount === null) return setProblem('Write a whole number, like 500.')
    if (discount > job.agreed_price) return setProblem('The discount is more than the price.')
    setProblem('')
    try {
      await save.mutateAsync({ id: job.id, discount })
      toast.success('Discount saved')
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }
  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Change discount"
      description={jobName(job)}
      footer={
        <Button disabled={save.isPending} onClick={() => void submit()}>
          {save.isPending ? 'Saving...' : 'Save discount'}
        </Button>
      }
    >
      <div className="grid gap-4">
        <FormField
          label="Discount in Rs"
          hint={
            discount !== null && discount <= job.agreed_price
              ? `Price ${formatMoney(job.agreed_price)}, patient pays ${formatMoney(job.agreed_price - discount)}`
              : `Price ${formatMoney(job.agreed_price)}`
          }
        >
          {(field) => (
            <Input
              {...field}
              inputMode="numeric"
              placeholder="0"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setProblem('')
              }}
            />
          )}
        </FormField>
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
