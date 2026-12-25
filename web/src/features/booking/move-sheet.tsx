import { useState } from 'react'
import { toast } from 'sonner'
import { useDentists } from '@/api/clinic'
import { type Slot, useMoveVisit, type Visit } from '@/api/schedule'
import { Stepper } from '@/components/shared/choices'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { Button } from '@/components/ui/button'
import { formatDayTime, formatMinutes, minutesBetween, nowText } from '@/lib/datetime'
import { ClashNotice } from './clash-notice'
import { stepMinutes } from './minutes'
import { SlotPicker } from './slot-picker'

/** Mount it only while it is open. */
export function MoveSheet({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const dentists = useDentists()
  const move = useMoveVisit()
  const [dentistId, setDentistId] = useState(visit.dentist_id)
  const [minutes, setMinutes] = useState(() => minutesBetween(visit.starts_at, visit.ends_at))
  const [slot, setSlot] = useState<Slot | null>(null)
  const [problem, setProblem] = useState<unknown>(null)

  function changeSlot(next: Slot | null) {
    setSlot(next)
    setProblem(null)
  }
  async function send(override_reason?: string) {
    await move.mutateAsync({ id: visit.id, dentist_id: dentistId, ...slot!, ...(override_reason && { override_reason }) })
    toast.success(`Moved to ${formatDayTime(slot!.starts_at)}`)
    onClose()
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Move visit"
      description={`${visit.patient}, now ${formatDayTime(visit.starts_at)}`}
      desktop="side"
      footer={
        <Button disabled={!slot || move.isPending} onClick={() => void send().catch(setProblem)}>
          {move.isPending ? 'Moving...' : slot ? `Move to ${formatDayTime(slot.starts_at)}` : 'Choose a new time'}
        </Button>
      }
    >
      <div className="grid gap-5">
        {problem !== null && (
          <ClashNotice
            problem={problem}
            branchId={visit.branch_id}
            dentistId={dentistId}
            minutes={minutes}
            after={slot?.starts_at ?? nowText()}
            onPick={changeSlot}
            onBookAnyway={send}
          />
        )}
        <FormField label="Dentist">
          {(field) => (
            <NativeSelect
              {...field}
              value={dentistId}
              onChange={(e) => {
                setDentistId(Number(e.target.value))
                changeSlot(null)
              }}
            >
              {/* The visit's own dentist may have left the clinic since. */}
              {!dentists.data?.some((d) => d.id === visit.dentist_id) && <option value={visit.dentist_id}>{visit.dentist}</option>}
              {dentists.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <Stepper
          label="How long"
          text={formatMinutes(minutes)}
          {...stepMinutes(minutes, (m) => {
            setMinutes(m)
            changeSlot(null)
          })}
        />
        <SlotPicker
          branchId={visit.branch_id}
          dentistId={dentistId}
          patientId={visit.patient_id}
          minutes={minutes}
          ignoreVisitId={visit.id}
          value={slot}
          onChange={changeSlot}
        />
      </div>
    </ResponsiveSheet>
  )
}
