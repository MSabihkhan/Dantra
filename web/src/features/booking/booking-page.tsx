import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Visit } from '@/api/schedule'
import { Segmented } from '@/components/shared/choices'
import { PageHeader } from '@/components/shared/page-header'
import { PatientPicker } from '@/components/shared/patient-picker'
import { BookedView } from './booked-view'
import { BookingForm } from './booking-form'

/**
 * Links other screens can use:
 *   /new                      start with the patient search
 *   /new?patient=12           patient already chosen
 *   /new?patient=12&job=34    and this treatment ticked
 *   /new?walkin=1             the patient is here now
 */
export default function BookingPage() {
  const [params, setParams] = useSearchParams()
  const [booked, setBooked] = useState<Visit | null>(null)
  const patientId = Number(params.get('patient')) || undefined
  const jobId = Number(params.get('job')) || undefined
  const walkIn = params.get('walkin') === '1'

  function change(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  if (booked) {
    return (
      <BookedView
        visit={booked}
        onAgain={() => {
          setBooked(null)
          setParams({}, { replace: true })
        }}
      />
    )
  }
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="New booking" backTo="/" />
      <Segmented
        label="When"
        className="mb-5 flex max-w-sm"
        value={walkIn ? 'now' : 'later'}
        onChange={(value) => change({ walkin: value === 'now' ? '1' : null })}
        options={[
          { value: 'later', label: 'Choose a time' },
          { value: 'now', label: 'Walk-in now' },
        ]}
      />
      {patientId ? (
        <BookingForm
          key={patientId}
          patientId={patientId}
          startJobId={jobId}
          walkIn={walkIn}
          onLater={() => change({ walkin: null })}
          onChangePatient={() => change({ patient: null, job: null })}
          onBooked={setBooked}
        />
      ) : (
        <div className="max-w-xl">
          <PatientPicker onPick={(patient) => change({ patient: String(patient.id) })} />
        </div>
      )}
    </div>
  )
}
