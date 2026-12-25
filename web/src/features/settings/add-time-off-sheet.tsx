import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError, errorMessage } from '@/api/client'
import { type TimeOffInput, useBranches, useChairs, useCreateTimeOff, useDentists, useWorkingHours } from '@/api/clinic'
import { ChoiceChip, Segmented } from '@/components/shared/choices'
import { DatePicker, TimeInput } from '@/components/shared/date-time'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { dateOf, joinDateTime, todayText } from '@/lib/datetime'
import { describeRange, wholeDays } from './day-off'
import { SwitchRow } from './parts'
import { VisitsToMove } from './visits-to-move'

type Kind = 'dentist' | 'clinic' | 'chair'
const REASONS: Record<Kind, string[]> = {
  dentist: ['Leave', 'Sick', 'Training'],
  clinic: ['Public holiday', 'Eid holiday', 'Maintenance'],
  chair: ['Broken', 'Being serviced'],
}

/** Mount it only while it is open. */
export function AddTimeOffSheet({ onClose }: { onClose: () => void }) {
  const create = useCreateTimeOff()
  const dentists = useDentists()
  const branches = useBranches()
  const chairs = useChairs()
  const hours = useWorkingHours()
  const [kind, setKind] = useState<Kind>('dentist')
  const [chosenId, setChosenId] = useState('')
  const [first, setFirst] = useState(todayText)
  const [last, setLast] = useState(first)
  const [allDay, setAllDay] = useState(true)
  const [from, setFrom] = useState('10:00')
  const [until, setUntil] = useState('14:00')
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<unknown>(null)
  const [saved, setSaved] = useState<{ off: TimeOffInput; days: string[]; count: number } | null>(null)

  const id = Number(chosenId) || null
  const chair = chairs.data?.find((c) => c.id === id)
  const branchName = (branchId: number) => branches.data?.find((b) => b.id === branchId)?.name
  const manyBranches = (branches.data?.length ?? 0) > 1
  const errors = problem instanceof ApiError ? problem.fields : {}

  function changeKind(next: Kind) {
    setKind(next)
    setChosenId('')
    setReason('')
    setProblem(null)
  }

  function target(): Pick<TimeOffInput, 'branch_id' | 'dentist_id' | 'chair_id'> {
    if (kind === 'dentist') return { dentist_id: id }
    if (kind === 'chair') return { chair_id: id, branch_id: chair?.branch_id }
    return { branch_id: id }
  }

  async function save() {
    const missing: Record<string, string> = {}
    if (kind !== 'clinic' && !id) missing.who = kind === 'dentist' ? 'Choose the dentist.' : 'Choose the chair.'
    if (!reason.trim()) missing.reason = 'Write a reason.'
    if (!allDay && (!from || !until)) missing.ends_at = 'Choose both times.'
    // Hours decide where a day with a night shift ends, so wait for them.
    const itsHours = (hours.data ?? []).filter((row) =>
      kind === 'dentist' ? row.dentist_id === id : !target().branch_id || row.branch_id === target().branch_id,
    )
    const range = allDay ? wholeDays(itsHours, first, last) : { starts_at: joinDateTime(first, from), ends_at: joinDateTime(last, until) }
    if (!missing.ends_at && range.ends_at <= range.starts_at) missing.ends_at = 'The end must be after the start.'
    if (Object.keys(missing).length > 0) return setProblem(new ApiError(0, 'invalid', 'Please check the form.', missing))

    setProblem(null)
    const off = { ...target(), ...range, reason: reason.trim() }
    try {
      const { visits_to_move } = await create.mutateAsync(off)
      if (visits_to_move.length === 0) {
        toast.success('Time off saved. No visits need moving.')
        return onClose()
      }
      setSaved({ off, days: [...new Set(visits_to_move.map((v) => dateOf(v.starts_at)))], count: visits_to_move.length })
    } catch (error) {
      setProblem(error)
    }
  }

  if (saved) {
    return (
      <ResponsiveSheet
        open
        onOpenChange={(open) => !open && onClose()}
        desktop="side"
        title={`Saved. ${saved.count === 1 ? '1 visit needs' : `${saved.count} visits need`} moving`}
        description={`${describeRange(saved.off)}. Call each patient, then move the visit.`}
        footer={
          <Button variant="outline" onClick={onClose}>
            Close, finish later
          </Button>
        }
      >
        <VisitsToMove off={saved.off} days={saved.days} />
      </ResponsiveSheet>
    )
  }

  const unknown = Object.entries(errors).filter(([name]) => !['who', 'reason', 'ends_at', 'dentist_id', 'chair_id'].includes(name))
  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add time off"
      footer={
        <Button disabled={create.isPending || hours.isPending} onClick={() => void save()}>
          {create.isPending ? 'Saving...' : 'Save time off'}
        </Button>
      }
    >
      <div className="grid gap-5">
        <Segmented
          label="Who is off"
          className="flex"
          value={kind}
          onChange={changeKind}
          options={[
            { value: 'dentist', label: 'Dentist' },
            { value: 'clinic', label: 'Clinic' },
            { value: 'chair', label: 'Chair' },
          ]}
        />
        {kind === 'dentist' && (
          <FormField label="Dentist" error={errors.who ?? errors.dentist_id}>
            {(field) => (
              <NativeSelect {...field} value={chosenId} onChange={(e) => setChosenId(e.target.value)}>
                <option value="">Choose</option>
                {dentists.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
        )}
        {kind === 'chair' && (
          <FormField label="Chair" error={errors.who ?? errors.chair_id}>
            {(field) => (
              <NativeSelect {...field} value={chosenId} onChange={(e) => setChosenId(e.target.value)}>
                <option value="">Choose</option>
                {chairs.data
                  ?.filter((c) => c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {manyBranches ? `${c.name}, ${branchName(c.branch_id)}` : c.name}
                    </option>
                  ))}
              </NativeSelect>
            )}
          </FormField>
        )}
        {kind === 'clinic' && manyBranches && (
          <FormField label="Branch">
            {(field) => (
              <NativeSelect {...field} value={chosenId} onChange={(e) => setChosenId(e.target.value)}>
                <option value="">All branches</option>
                {branches.data?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label="First day">
            {(field) => (
              <DatePicker
                {...field}
                className="w-full"
                value={first}
                min={todayText()}
                nearNames
                onChange={(day) => {
                  setFirst(day)
                  if (last < day) setLast(day)
                }}
              />
            )}
          </FormField>
          <FormField label="Last day">
            {(field) => <DatePicker {...field} className="w-full" value={last} min={first} nearNames onChange={setLast} />}
          </FormField>
        </div>
        <SwitchRow label="All day" checked={allDay} onChange={setAllDay} />
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From">
              {(field) => <TimeInput {...field} value={from} onChange={(e) => setFrom(e.target.value)} />}
            </FormField>
            <FormField label={first === last ? 'Until' : 'Until, on the last day'}>
              {(field) => <TimeInput {...field} value={until} onChange={(e) => setUntil(e.target.value)} />}
            </FormField>
          </div>
        )}
        {errors.ends_at && <InlineError>{errors.ends_at}</InlineError>}
        <div className="grid gap-3">
          <FormField label="Reason" error={errors.reason}>
            {(field) => <Input {...field} value={reason} maxLength={300} placeholder="Tap below or type" onChange={(e) => setReason(e.target.value)} />}
          </FormField>
          <div className="flex flex-wrap gap-2">
            {REASONS[kind].map((text) => (
              <ChoiceChip key={text} selected={reason === text} onClick={() => setReason(text)}>
                {text}
              </ChoiceChip>
            ))}
          </div>
        </div>
        <InlineError>
          {problem !== null
            ? (Object.keys(errors).length === 0 || unknown.length > 0) && errorMessage(problem)
            : hours.isError && !hours.data && errorMessage(hours.error)}
        </InlineError>
      </div>
    </ResponsiveSheet>
  )
}
