import { MagnifyingGlassIcon, UserPlusIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { type PatientRow, usePatientSearch } from '@/api/patients'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebounced } from '@/hooks/use-debounced'
import { formatPhone } from '@/lib/phone'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import { MedicalAlert } from './medical-alert'
import { NewPatientForm } from './new-patient-form'
import { ListSkeleton, QueryView } from './states'

/** Name, phone, file number and alerts. Use it wherever a patient is one row. */
export function PatientSummary({ patient }: { patient: PatientRow }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{patient.full_name}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {formatPhone(patient.phone)}
        <span className="ml-3">File {patient.patient_no}</span>
      </p>
      <MedicalAlert text={patient.medical_alerts} className="mt-1" />
    </div>
  )
}

/** Search by name, phone or file number, or add someone new without leaving the page. */
export function PatientPicker({ onPick }: { onPick: (patient: PatientRow) => void }) {
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const q = useDebounced(text.trim())
  const search = usePatientSearch(q)

  if (adding) return <NewPatientForm startWith={text.trim()} onCreated={onPick} onCancel={() => setAdding(false)} />

  return (
    <div className="grid gap-3">
      <FormField label="Find patient">
        {(field) => (
          <div className="relative">
            <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              {...field}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoFocus
              placeholder="Name, phone or file number"
              className="pl-10"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}
      </FormField>
      <Button type="button" variant="outline" className="min-w-0 justify-start" onClick={() => setAdding(true)}>
        <UserPlusIcon className="text-primary" />
        <span className="truncate">{text.trim() ? `Add "${text.trim()}" as a new patient` : 'Add new patient'}</span>
      </Button>
      <QueryView
        query={search}
        skeleton={<ListSkeleton rows={4} />}
        empty={<p className="py-6 text-center text-sm text-muted-foreground">No patient found. Check the spelling, or add them.</p>}
      >
        {(rows) => (
          <ul aria-label="Patients" className={cn('divide-y transition-opacity', search.isPlaceholderData && 'opacity-60')}>
            {rows.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onPick(p)}
                  className="block min-h-14 w-full rounded-lg px-2 py-3 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted"
                >
                  <PatientSummary patient={p} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </div>
  )
}
