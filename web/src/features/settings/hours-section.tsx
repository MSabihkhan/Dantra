import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { type Branch, clinicKeys, useBranches, useDentists, useSetWorkingHours, useWorkingHours, type WorkingHours } from '@/api/clinic'
import { DatePicker } from '@/components/shared/date-time'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { EmptyState, InlineError, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { formatDay, formatDayNear, todayText } from '@/lib/datetime'
import { CopyDaySheet } from './copy-day-sheet'
import { DayRow } from './day-row'
import { Note, SaveBar, Section } from './parts'
import { DAY_NAMES, laterStarts, toHours, type Week, weekOn, weekProblem } from './week'

export function HoursSection() {
  const dentists = useDentists()
  const branches = useBranches()
  const [dentistId, setDentistId] = useState<number | null>(null)
  const [branchId, setBranchId] = useState<number | null>(null)
  const dentist = dentists.data?.find((d) => d.id === dentistId) ?? dentists.data?.[0]
  const branch = branches.data?.find((b) => b.id === branchId) ?? branches.data?.[0]

  return (
    <Section title="Working hours" about="Patients can only be booked inside these times.">
      <QueryView
        query={dentists}
        empty={
          <EmptyState
            title="No dentist yet"
            text="Add a staff member who sees patients, then set their hours here."
            action={
              <Button asChild>
                <Link to="/settings/staff">Open staff</Link>
              </Button>
            }
          />
        }
      >
        {(people) => (
          <QueryView
            query={branches}
            empty={
              <EmptyState
                title="No branch yet"
                text="Add a branch first."
                action={
                  <Button asChild>
                    <Link to="/settings/places">Open branches</Link>
                  </Button>
                }
              />
            }
          >
            {(places) => (
              <>
                <div className="mb-5 grid gap-4 md:grid-cols-2">
                  <FormField label="Dentist">
                    {(field) => (
                      <NativeSelect {...field} value={dentist!.id} onChange={(e) => setDentistId(Number(e.target.value))}>
                        {people.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name}
                          </option>
                        ))}
                      </NativeSelect>
                    )}
                  </FormField>
                  {places.length > 1 && (
                    <FormField label="Branch">
                      {(field) => (
                        <NativeSelect {...field} value={branch!.id} onChange={(e) => setBranchId(Number(e.target.value))}>
                          {places.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </NativeSelect>
                      )}
                    </FormField>
                  )}
                </div>
                <Timetable key={`${dentist!.id}/${branch!.id}`} dentistId={dentist!.id} branch={branch!} />
              </>
            )}
          </QueryView>
        )}
      </QueryView>
    </Section>
  )
}

function Timetable({ dentistId, branch }: { dentistId: number; branch: Branch }) {
  const hours = useWorkingHours(dentistId)
  return (
    <QueryView query={hours} skeleton={<ListSkeleton rows={7} />}>
      {(rows) => <Editor dentistId={dentistId} branch={branch} rows={rows.filter((row) => row.branch_id === branch.id)} />}
    </QueryView>
  )
}

function Editor({ dentistId, branch, rows }: { dentistId: number; branch: Branch; rows: WorkingHours[] }) {
  const queryClient = useQueryClient()
  const save = useSetWorkingHours()
  const [from, setFrom] = useState(todayText)
  /** Null until something is changed. */
  const [draft, setDraft] = useState<Week | null>(null)
  const [openDay, setOpenDay] = useState<number | null>(null)
  const [copying, setCopying] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const week = draft ?? weekOn(rows, from)
  const later = laterStarts(rows, from)
  const wrong = draft && weekProblem(draft)

  const setDay = (day: number, shifts: Week[number]) => {
    setProblem('')
    setDraft(week.map((old, i) => (i === day ? shifts : old)))
  }

  async function send() {
    if (wrong) {
      setOpenDay(wrong.day)
      return setProblem(wrong.message)
    }
    setProblem('')
    try {
      const saved = await save.mutateAsync({ dentist_id: dentistId, branch_id: branch.id, valid_from: from, hours: toHours(week) })
      // The answer is the new timetable: show it at once instead of the old one for a moment.
      queryClient.setQueryData(clinicKeys.workingHours(dentistId), saved)
      setDraft(null)
      setOpenDay(null)
      toast.success(`Hours saved. First day: ${formatDayNear(from)}`)
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <>
      {later.length > 0 && (
        <Note className="mb-5">
          <p>
            {draft ? `Saving also replaces the hours that start on ${later.map(formatDay).join(' and ')}.` : `New hours start on ${formatDay(later[0])}.`}
          </p>
          {!draft && (
            <Button variant="link" className="h-auto min-h-11 px-0 md:min-h-8" onClick={() => setFrom(later[0])}>
              Show those hours
            </Button>
          )}
        </Note>
      )}
      <ul aria-label="Week" className="-mx-4 divide-y border-y bg-card md:mx-0 md:rounded-lg md:border">
        {DAY_NAMES.map((name, day) => (
          <DayRow
            key={name}
            name={name}
            week={week}
            day={day}
            open={openDay === day}
            wrong={wrong?.day === day ? wrong.message : undefined}
            onToggle={() => setOpenDay(openDay === day ? null : day)}
            onChange={(shifts) => setDay(day, shifts)}
            onCopy={() => setCopying(day)}
          />
        ))}
      </ul>
      {week.every((shifts) => shifts.length === 0) && (
        <p className="mt-3 text-sm text-warning">No working day is chosen, so nobody can be booked with this dentist.</p>
      )}
      <div className="mt-6 grid gap-4">
        <FormField label="Start using these hours on" hint="For Ramadan hours, choose the first day of Ramadan here.">
          {(field) => <DatePicker {...field} value={from} onChange={setFrom} min={todayText()} nearNames />}
        </FormField>
        <Note>Visits that are already booked are not moved. Check the calendar after you change the hours.</Note>
        <InlineError>{problem}</InlineError>
      </div>
      <SaveBar
        show={draft !== null}
        busy={save.isPending}
        onSave={() => void send()}
        onUndo={() => {
          setDraft(null)
          setProblem('')
        }}
      />
      {copying !== null && (
        <CopyDaySheet
          day={copying}
          onClose={() => setCopying(null)}
          onCopy={(days) => {
            setDraft(week.map((old, i) => (days.includes(i) ? week[copying] : old)))
            setProblem('')
          }}
        />
      )}
    </>
  )
}
