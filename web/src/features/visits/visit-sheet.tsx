import { CaretRightIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { usePatientJobs } from '@/api/patients'
import { useAddVisitJob, useCancelVisit, useRemoveVisitJob, useSaveNotes, useVisit, type Visit } from '@/api/schedule'
import { AddTreatmentSheet } from '@/components/shared/add-treatment-sheet'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { FormField } from '@/components/shared/form-field'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { Phone } from '@/components/shared/phone'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { ListSkeleton, QueryView } from '@/components/shared/states'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { MoveSheet } from '@/features/booking/move-sheet'
import { useNow } from '@/hooks/use-now'
import { formatDayNear, formatTimeRange } from '@/lib/datetime'
import { can } from '@/lib/permissions'
import { StatusButtons } from './status-buttons'
import { visitMessage } from './visit-text'

/** Everything about one visit. Open it from any screen; mount it only while it is open. */
export function VisitSheet({ visitId, onClose }: { visitId: number; onClose: () => void }) {
  const query = useVisit(visitId)
  const visit = query.data
  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      desktop="side"
      title={visit?.patient ?? 'Visit'}
      description={visit && `${formatDayNear(visit.starts_at)}, ${formatTimeRange(visit.starts_at, visit.ends_at)}`}
    >
      <QueryView query={query} skeleton={<ListSkeleton rows={4} />}>
        {(data) => <VisitDetails visit={data} />}
      </QueryView>
    </ResponsiveSheet>
  )
}

function VisitDetails({ visit }: { visit: Visit }) {
  const me = useMe()
  const now = useNow()
  const navigate = useNavigate()
  const cancel = useCancelVisit()
  const [sheet, setSheet] = useState<'move' | 'cancel' | 'treatment' | null>(null)
  const canMove = visit.status === 'booked' || visit.status === 'confirmed'
  const canCancel = canMove || visit.status === 'arrived'

  return (
    <div className="grid gap-5">
      <MedicalAlert text={visit.medical_alerts} variant="box" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <StatusBadge status={visit.status} />
        <span>{visit.dentist}</span>
        <span className="text-muted-foreground">{visit.chair}</span>
      </div>
      <StatusButtons visit={visit} now={now} className="*:flex-1" />
      <Phone phone={visit.phone} name={visit.patient} message={visitMessage(visit, me.clinic.name, now)} />

      {visit.complaint && <Block title="Complaint">{visit.complaint}</Block>}
      {visit.kind === 'treatment' && <Treatments visit={visit} />}
      {visit.kind === 'checkup' && visit.status === 'completed' && (
        <Button variant="outline" onClick={() => setSheet('treatment')}>
          <PlusIcon />
          Add treatment from this checkup
        </Button>
      )}
      {visit.override_reason && <Block title="Booked anyway because">{visit.override_reason}</Block>}
      {visit.cancel_reason && <Block title="Cancelled because">{visit.cancel_reason}</Block>}
      {can(me.role, 'clinical.write') && <Notes key={visit.id} visit={visit} />}

      <div className="grid gap-2 border-t pt-4">
        <Button asChild variant="ghost" className="justify-between px-2">
          <Link to={`/patients/${visit.patient_id}`}>
            Open patient page
            <CaretRightIcon />
          </Link>
        </Button>
        {(canMove || canCancel) && (
          <div className="grid grid-cols-2 gap-2">
            {canMove && (
              <Button variant="outline" onClick={() => setSheet('move')}>
                Move
              </Button>
            )}
            {canCancel && (
              <Button variant="destructive" onClick={() => setSheet('cancel')}>
                Cancel visit
              </Button>
            )}
          </div>
        )}
      </div>

      {sheet === 'move' && <MoveSheet visit={visit} onClose={() => setSheet(null)} />}
      <ConfirmSheet
        open={sheet === 'cancel'}
        onOpenChange={(open) => !open && setSheet(null)}
        title="Cancel this visit?"
        description="The time becomes free for someone else."
        reasonLabel="Reason, for example: patient is travelling"
        confirmLabel="Cancel visit"
        destructive
        onConfirm={async (reason) => {
          await cancel.mutateAsync({ id: visit.id, reason })
          toast.success('Visit cancelled')
        }}
      />
      <AddTreatmentSheet
        open={sheet === 'treatment'}
        onOpenChange={(open) => !open && setSheet(null)}
        patient={{ id: visit.patient_id, full_name: visit.patient }}
        checkupId={visit.id}
        advice={visit.notes}
        onAdded={(job) =>
          toast.success(`${job.procedure} added`, {
            action: { label: 'Book it', onClick: () => void navigate(`/new?patient=${visit.patient_id}&job=${job.id}`) },
          })
        }
      />
    </div>
  )
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="text-sm">
    <p className="text-muted-foreground">{title}</p>
    <p className="mt-0.5">{children}</p>
  </div>
)

/** Treatments done in this sitting. Anything not worked on that day should be taken off. */
function Treatments({ visit }: { visit: Visit }) {
  const [adding, setAdding] = useState(false)
  const jobs = usePatientJobs(adding ? visit.patient_id : undefined)
  const add = useAddVisitJob()
  const remove = useRemoveVisitJob()
  const editable = visit.status !== 'cancelled' && visit.status !== 'no_show'
  const onError = (error: unknown) => toast.error(errorMessage(error))
  const more = jobs.data?.filter((job) => job.status === 'open' && !visit.jobs.some((v) => v.id === job.id))

  return (
    <section>
      <h3 className="text-sm text-muted-foreground">Treatments in this visit</h3>
      <ul className="divide-y">
        {visit.jobs.map((job) => (
          <li key={job.id} className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>
              {job.procedure}
              {job.tooth && <span className="text-muted-foreground"> tooth {job.tooth}</span>}
            </span>
            {editable && visit.jobs.length > 1 && (
              <Button
                variant="ghost"
                size="icon"
                disabled={remove.isPending}
                aria-label={`Take ${job.procedure} off this visit`}
                onClick={() => remove.mutate({ id: visit.id, job_id: job.id }, { onError })}
              >
                <TrashIcon className="text-muted-foreground" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {editable && !adding && (
        <Button variant="ghost" size="sm" className="-ml-3" onClick={() => setAdding(true)}>
          <PlusIcon />
          Add another treatment
        </Button>
      )}
      {adding && jobs.isPending && <p className="py-2 text-sm text-muted-foreground">Loading...</p>}
      {adding && more?.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">This patient has no other open treatment.</p>
      )}
      {adding && !!more?.length && (
        <div className="mt-2 flex flex-wrap gap-2">
          {more.map((job) => (
            <Button
              key={job.id}
              variant="outline"
              disabled={add.isPending}
              onClick={() => add.mutate({ id: visit.id, job_id: job.id }, { onError, onSuccess: () => setAdding(false) })}
            >
              <PlusIcon />
              {[job.procedure, job.tooth].filter(Boolean).join(' ')}
            </Button>
          ))}
        </div>
      )}
    </section>
  )
}

function Notes({ visit }: { visit: Visit }) {
  const saveNotes = useSaveNotes()
  const saved = visit.notes ?? ''
  const [text, setText] = useState(saved)
  return (
    <div className="grid gap-2">
      <FormField label="Dentist's notes">
        {(field) => <Textarea {...field} value={text} onChange={(e) => setText(e.target.value)} placeholder="What you found and what to do next" />}
      </FormField>
      {text !== saved && (
        <Button
          variant="secondary"
          disabled={saveNotes.isPending}
          onClick={() =>
            saveNotes.mutate(
              { id: visit.id, notes: text },
              { onSuccess: () => toast.success('Notes saved'), onError: (error) => toast.error(errorMessage(error)) },
            )
          }
        >
          {saveNotes.isPending ? 'Saving...' : 'Save notes'}
        </Button>
      )}
    </div>
  )
}
