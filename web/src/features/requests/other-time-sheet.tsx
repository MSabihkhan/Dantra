import { useState } from 'react'
import type { ChangeRequest, Slot } from '@/api/schedule'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { Button } from '@/components/ui/button'
import { SlotPicker } from '@/features/booking/slot-picker'
import { formatDayTime, minutesBetween } from '@/lib/datetime'

interface OtherTimeSheetProps {
  request: ChangeRequest
  onClose: () => void
  onChoose: (slot: Slot) => void
}
/** Mount it only while it is open. */
export function OtherTimeSheet({ request: { visit, wanted_start }, onClose, onChoose }: OtherTimeSheetProps) {
  const [slot, setSlot] = useState<Slot | null>(null)
  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      desktop="side"
      title="Choose another time"
      description={`${visit.patient} with ${visit.dentist}${wanted_start ? `. Asked for ${formatDayTime(wanted_start)}` : ''}`}
      footer={
        <Button
          disabled={!slot}
          onClick={() => {
            onChoose(slot!)
            onClose()
          }}
        >
          {slot ? `Move to ${formatDayTime(slot.starts_at)}` : 'Choose a time'}
        </Button>
      }
    >
      <SlotPicker
        branchId={visit.branch_id}
        dentistId={visit.dentist_id}
        patientId={visit.patient_id}
        minutes={minutesBetween(visit.starts_at, visit.ends_at)}
        ignoreVisitId={visit.id}
        value={slot}
        onChange={setSlot}
      />
    </ResponsiveSheet>
  )
}
