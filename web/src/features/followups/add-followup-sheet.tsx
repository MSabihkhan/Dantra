import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { type FollowupReason, FOLLOWUP_REASONS, useCreateFollowup } from '@/api/followups'
import type { PatientRow } from '@/api/patients'
import { ChoiceChip } from '@/components/shared/choices'
import { DatePicker } from '@/components/shared/date-time'
import { FormField } from '@/components/shared/form-field'
import { PatientPicker, PatientSummary } from '@/components/shared/patient-picker'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { addDays, formatDayNear, todayText } from '@/lib/datetime'

const REASONS = Object.entries(FOLLOWUP_REASONS) as [FollowupReason, string][]
const WHEN = [
  { days: 0, label: 'Today' },
  { days: 1, label: 'Tomorrow' },
  { days: 7, label: 'In a week' },
  { days: 30, label: 'In a month' },
  { days: 180, label: 'In 6 months' },
]

/** Mount it only while it is open. */
export function AddFollowupSheet({ onClose }: { onClose: () => void }) {
  const create = useCreateFollowup()
  const [patient, setPatient] = useState<PatientRow | null>(null)
  const [reason, setReason] = useState<FollowupReason>('follow_up')
  const [day, setDay] = useState(() => addDays(todayText(), 1))
  const [problem, setProblem] = useState('')

  async function save() {
    setProblem('')
    try {
      await create.mutateAsync({ patient_id: patient!.id, due_on: day, reason })
      toast.success(`Added. Call ${patient!.full_name}: ${formatDayNear(day)}`)
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add a follow-up"
      description={patient ? undefined : 'Who should we call?'}
      footer={
        patient && (
          <Button disabled={create.isPending} onClick={() => void save()}>
            {create.isPending ? 'Saving...' : 'Add to the list'}
          </Button>
        )
      }
    >
      {!patient ? (
        <PatientPicker onPick={setPatient} />
      ) : (
        <div className="grid gap-6">
          <div className="flex items-start justify-between gap-3 border-b pb-4">
            <PatientSummary patient={patient} />
            <Button variant="outline" size="sm" onClick={() => setPatient(null)}>
              Change
            </Button>
          </div>
          <section className="grid gap-3" aria-label="Why">
            <h3 className="text-sm font-medium">Why</h3>
            <div className="flex flex-wrap gap-2">
              {REASONS.map(([value, label]) => (
                <ChoiceChip key={value} selected={reason === value} onClick={() => setReason(value)}>
                  {label}
                </ChoiceChip>
              ))}
            </div>
          </section>
          <section className="grid gap-3" aria-label="When to call">
            <FormField label="When to call">
              {(field) => <DatePicker {...field} value={day} onChange={setDay} min={todayText()} nearNames />}
            </FormField>
            <div className="flex flex-wrap gap-2">
              {WHEN.map(({ days, label }) => {
                const date = addDays(todayText(), days)
                return (
                  <ChoiceChip key={days} selected={day === date} onClick={() => setDay(date)}>
                    {label}
                  </ChoiceChip>
                )
              })}
            </div>
          </section>
          <InlineError>{problem}</InlineError>
        </div>
      )}
    </ResponsiveSheet>
  )
}
