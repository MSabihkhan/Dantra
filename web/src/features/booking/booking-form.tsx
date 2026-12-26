import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { useChairs, useDentists } from '@/api/clinic'
import { type Job, useCheckupsToAssign } from '@/api/jobs'
import { usePatient, usePatientJobs, usePatientVisits } from '@/api/patients'
import { type Slot, scheduleApi, useBookVisit, type Visit, type VisitKind } from '@/api/schedule'
import { useBranch } from '@/app/branch'
import { AddTreatmentSheet } from '@/components/shared/add-treatment-sheet'
import { ChoiceChip, Stepper } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { PatientSummary } from '@/components/shared/patient-picker'
import { ErrorState, ListSkeleton } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { addDays, addMinutes, formatDay, formatDayTime, formatMinutes, nowText, todayText } from '@/lib/datetime'
import { ClashNotice } from './clash-notice'
import { findChair } from './find-chair'
import { stepMinutes } from './minutes'
import { SlotPicker } from './slot-picker'

const COMMON_COMPLAINTS = ['Tooth pain', 'Swelling', 'Bleeding gums', 'Broken tooth', 'Cleaning', 'Regular checkup']
const CHECKUP_MINUTES = 30
const LAST_DENTIST = 'dental.dentist'

/** The next 5-minute mark, so a walk-in never starts in the past. */
const walkInStart = () => {
  const now = nowText()
  return addMinutes(now, (5 - (Number(now.slice(14, 16)) % 5)) % 5 || 5)
}

interface BookingFormProps {
  patientId: number
  startJobId?: number
  walkIn: boolean
  /** Leave walk-in mode and choose a time. */
  onLater: () => void
  onChangePatient: () => void
  onBooked: (visit: Visit) => void
}

/** Loads what decides between a checkup and a treatment, then shows the form. */
export function BookingForm(props: BookingFormProps) {
  const patient = usePatient(props.patientId)
  const jobs = usePatientJobs(props.patientId)
  const failed = [patient, jobs].find((query) => query.isError && !query.data)
  if (failed) return <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
  if (!patient.data || !jobs.data) return <ListSkeleton rows={4} />
  return <LoadedForm {...props} patient={patient.data} openJobs={jobs.data.filter((job) => job.status === 'open')} />
}

interface LoadedFormProps extends BookingFormProps {
  patient: NonNullable<ReturnType<typeof usePatient>['data']>
  openJobs: Job[]
}
function LoadedForm({ patient, openJobs, startJobId, walkIn, onLater, onChangePatient, onBooked }: LoadedFormProps) {
  const me = useMe()
  const { branch } = useBranch()
  const dentists = useDentists()
  const chairs = useChairs(branch.id)
  const toAssign = useCheckupsToAssign(addDays(todayText(), -90))
  const visits = usePatientVisits(patient.id)
  const upcoming = visits.data?.filter(
    (v) => (v.status === 'booked' || v.status === 'confirmed') && v.starts_at >= nowText(),
  )
  const book = useBookVisit()

  const [chosenKind, setKind] = useState<VisitKind | null>(null)
  const [chosenJobIds, setJobIds] = useState<number[] | null>(startJobId ? [startJobId] : null)
  const [complaint, setComplaint] = useState('')
  const [chosenDentist, setDentist] = useState<number | null>(null)
  const [chosenMinutes, setMinutes] = useState<number | null>(null)
  const [picked, setPicked] = useState<{ slot: Slot; plan: string } | null>(null)
  const [problem, setProblem] = useState<unknown>(null)
  const [addingTreatment, setAddingTreatment] = useState(false)
  const [busy, setBusy] = useState(false)

  // The app decides: an open treatment means treatment, otherwise a checkup comes first.
  const kind = openJobs.length === 0 ? 'checkup' : (chosenKind ?? 'treatment')
  const jobIds = (chosenJobIds ?? (openJobs.length === 1 ? [openJobs[0].id] : [])).filter((id) =>
    openJobs.some((job) => job.id === id),
  )
  const jobs = openJobs.filter((job) => jobIds.includes(job.id))
  const finishedCheckup = toAssign.data?.find((checkup) => checkup.patient_id === patient.id)

  // Dentist: who was tapped, else the treatment's own dentist, else you, else the last one used here.
  const list = dentists.data ?? []
  const guess =
    (kind === 'treatment' && list.find((d) => d.id === jobs.find((job) => job.dentist_id)?.dentist_id)) ||
    list.find((d) => d.id === me.staff_id) ||
    list.find((d) => d.id === Number(localStorage.getItem(LAST_DENTIST))) ||
    (list.length === 1 && list[0])
  const dentistId = chosenDentist ?? (guess ? guess.id : null)

  const planned = kind === 'treatment' ? jobs.reduce((sum, job) => sum + job.minutes, 0) : CHECKUP_MINUTES
  const minutes = chosenMinutes ?? (planned || CHECKUP_MINUTES)

  // A chosen time counts only for the dentist and length it was chosen for.
  const plan = `${branch.id}/${dentistId}/${minutes}`
  const slot = picked?.plan === plan ? picked.slot : null
  const pick = (next: Slot) => {
    setPicked({ slot: next, plan })
    setProblem(null)
  }

  const missing =
    kind === 'checkup' && !complaint.trim()
      ? 'Write the complaint'
      : kind === 'treatment' && jobs.length === 0
        ? 'Choose a treatment'
        : !dentistId
          ? 'Choose a dentist'
          : !walkIn && !slot
            ? 'Choose a time'
            : null

  /** Throws the API's error, so "Book anyway" can show it in its own sheet. */
  async function send(override_reason?: string) {
    let target = slot
    if (walkIn) {
      const starts_at = walkInStart()
      const times = { starts_at, ends_at: addMinutes(starts_at, minutes) }
      const chairIds = (chairs.data ?? []).filter((c) => c.active).map((c) => c.id)
      const chair_id = await findChair(
        { branch_id: branch.id, patient_id: patient.id, dentist_id: dentistId!, ...times },
        chairIds,
      )
      if (chair_id === null) return setProblem('Every chair is taken right now.')
      target = { ...times, chair_id }
    }
    const visit = await book.mutateAsync({
      branch_id: branch.id,
      patient_id: patient.id,
      dentist_id: dentistId!,
      kind,
      source: walkIn ? 'walk_in' : 'phone',
      ...target!,
      ...(kind === 'checkup' ? { complaint: complaint.trim() } : { job_ids: jobIds }),
      ...(override_reason && { override_reason }),
    })
    localStorage.setItem(LAST_DENTIST, String(dentistId))
    if (!walkIn) return onBooked(visit)
    try {
      onBooked(await scheduleApi.setStatus({ id: visit.id, status: 'arrived' }))
    } catch (error) {
      toast.error(`Booked, but not marked as arrived. ${errorMessage(error)}`)
      onBooked(visit)
    }
  }

  async function confirm() {
    setBusy(true)
    setProblem(null)
    try {
      await send()
    } catch (error) {
      setProblem(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-x-10 gap-y-7 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="grid grid-cols-1 content-start gap-7">
        <div className="flex items-start justify-between gap-3 border-b pb-4">
          <div className="min-w-0">
            <PatientSummary patient={patient} />
            {!!upcoming?.length && (
              <p className="mt-1 text-sm text-warning">
                Already booked: {upcoming.map((v) => formatDayTime(v.starts_at)).reverse().join('; ')}
              </p>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={onChangePatient}>
            Change
          </Button>
        </div>

        {kind === 'treatment' ? (
          <Section title="Treatment">
            <ul className="divide-y rounded-lg border bg-card">
              {openJobs.map((job) => (
                <li key={job.id}>
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2.5">
                    <Checkbox
                      checked={jobIds.includes(job.id)}
                      onCheckedChange={(on) => {
                        setJobIds(on ? [...jobIds, job.id] : jobIds.filter((id) => id !== job.id))
                        setMinutes(null)
                      }}
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-medium">
                        {job.procedure}
                        {job.tooth && ` tooth ${job.tooth}`}
                      </span>
                      <span className="text-muted-foreground">
                        Visit {job.sessions_done + 1} of {Math.max(job.planned_sessions, job.sessions_done + 1)}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{formatMinutes(job.minutes)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <TextAction onClick={() => setKind('checkup')}>New problem? Book a checkup instead</TextAction>
          </Section>
        ) : (
          <Section title="Checkup">
            {openJobs.length === 0 && finishedCheckup && (
              <div className="grid gap-3 rounded-lg bg-accent p-3 text-sm text-accent-foreground">
                <p>
                  The checkup on {formatDay(finishedCheckup.starts_at)} is finished. Add the treatment first, then book it here.
                </p>
                <Button variant="outline" className="justify-self-start text-foreground" onClick={() => setAddingTreatment(true)}>
                  Add treatment
                </Button>
              </div>
            )}
            <FormField label="What is the problem?">
              {(field) => (
                <Input {...field} value={complaint} onChange={(e) => setComplaint(e.target.value)} maxLength={200} placeholder="Tap below or type" />
              )}
            </FormField>
            <div className="flex flex-wrap gap-2">
              {COMMON_COMPLAINTS.map((text) => (
                <ChoiceChip key={text} selected={complaint === text} onClick={() => setComplaint(text)}>
                  {text}
                </ChoiceChip>
              ))}
            </div>
            {openJobs.length > 0 ? (
              <TextAction onClick={() => setKind('treatment')}>Book an open treatment instead</TextAction>
            ) : (
              !finishedCheckup && (
                <TextAction onClick={() => setAddingTreatment(true)}>Already checked? Add treatment without a checkup</TextAction>
              )
            )}
          </Section>
        )}

        <Section title="Dentist">
          {dentists.isError && !dentists.data ? (
            <ErrorState error={dentists.error} onRetry={() => void dentists.refetch()} className="py-4" />
          ) : dentists.data?.length === 0 ? (
            <p className="text-sm text-muted-foreground">No dentist yet. The owner can add one in Settings.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {list.map((d) => (
                <ChoiceChip key={d.id} selected={d.id === dentistId} onClick={() => setDentist(d.id)}>
                  {d.full_name}
                </ChoiceChip>
              ))}
            </div>
          )}
        </Section>
        <Section title="How long">
          <Stepper label="How long" text={formatMinutes(minutes)} {...stepMinutes(minutes, setMinutes)} />
        </Section>
      </div>

      <div className="grid grid-cols-1 content-start gap-5">
        {!walkIn && (
          <Section title="Time">
            {dentistId ? (
              <SlotPicker
                branchId={branch.id}
                dentistId={dentistId}
                patientId={patient.id}
                minutes={minutes}
                value={slot}
                onChange={pick}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Choose a dentist to see free times.</p>
            )}
          </Section>
        )}
        <div className="fixed inset-x-0 bottom-0 z-30 grid gap-3 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:sticky md:bottom-4 md:rounded-xl md:border md:p-4 md:shadow-raised">
          {problem !== null && dentistId && (
            <ClashNotice
              problem={problem}
              branchId={branch.id}
              dentistId={dentistId}
              minutes={minutes}
              after={walkIn || !slot ? nowText() : slot.starts_at}
              onPick={(next) => {
                pick(next)
                if (walkIn) onLater() // that time is not "now" any more
              }}
              onBookAnyway={send}
            />
          )}
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm" aria-live="polite">
              {missing ? (
                <span className="text-muted-foreground">{missing}</span>
              ) : (
                <>
                  <span className="block font-medium">{walkIn ? 'Now' : formatDayTime(slot!.starts_at)}</span>
                  <span className="block truncate text-muted-foreground">{list.find((d) => d.id === dentistId)?.full_name}</span>
                </>
              )}
            </p>
            <Button size="lg" disabled={missing !== null || busy || (walkIn && chairs.isPending)} onClick={() => void confirm()}>
              {busy ? 'Booking...' : walkIn ? 'Add walk-in' : 'Confirm booking'}
            </Button>
          </div>
        </div>
      </div>

      <AddTreatmentSheet
        open={addingTreatment}
        onOpenChange={setAddingTreatment}
        patient={patient}
        checkupId={finishedCheckup?.id}
        advice={finishedCheckup?.notes}
        onAdded={(job) => {
          setKind('treatment')
          setJobIds([...jobIds, job.id])
          setMinutes(null)
        }}
      />
    </div>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="grid gap-3">
    <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
    {children}
  </section>
)

const TextAction = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button type="button" variant="link" className="h-auto min-h-11 justify-self-start px-0 text-left whitespace-normal md:min-h-8" onClick={onClick}>
    {children}
  </Button>
)
