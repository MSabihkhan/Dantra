import { MagnifyingGlassIcon, UserPlusIcon, UsersIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { type PatientRow, usePatientSearch } from '@/api/patients'
import { type Column, DataList } from '@/components/shared/data-list'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { NewPatientForm } from '@/components/shared/new-patient-form'
import { PageHeader } from '@/components/shared/page-header'
import { PatientSummary } from '@/components/shared/patient-picker'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState, ListSkeleton, QueryView } from '@/components/shared/states'
import { BlurFade } from '@/components/ui/blur-fade'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebounced } from '@/hooks/use-debounced'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatPhone } from '@/lib/phone'
import { cn } from '@/lib/utils'

/** The API gives at most this many. */
const SEARCH_LIMIT = 20

const COLUMNS: Column<PatientRow>[] = [
  { header: 'File', cell: (p) => p.patient_no, className: 'w-20 tabular-nums text-muted-foreground' },
  { header: 'Name', cell: (p) => <span className="font-medium">{p.full_name}</span> },
  { header: 'Phone', cell: (p) => formatPhone(p.phone), className: 'tabular-nums' },
  { header: 'Medical alerts', cell: (p) => <MedicalAlert text={p.medical_alerts} /> },
]

/** /patients?q=ali keeps the search, so Back from a patient returns to the same list. */
export default function PatientsPage() {
  const navigate = useNavigate()
  const readOnly = useReadOnly()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const [adding, setAdding] = useState(false)
  const q = useDebounced(text.trim(), 150)
  const search = usePatientSearch(q)

  function type(next: string) {
    setText(next)
    setParams(next.trim() ? { q: next.trim() } : {}, { replace: true })
  }
  const addButton = (label: string) => (
    <Button disabled={readOnly} onClick={() => setAdding(true)} className="max-w-full">
      <UserPlusIcon />
      <span className="truncate">{label}</span>
    </Button>
  )

  return (
    <>
      <PageHeader title="Patients" actions={addButton('Add patient')} />
      <div className="relative mb-4 md:max-w-md">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          aria-label="Find a patient by name, phone or file number"
          placeholder="Name, phone or file number"
          className="pl-10"
          value={text}
          onChange={(e) => type(e.target.value)}
        />
      </div>

      <QueryView
        query={search}
        skeleton={<ListSkeleton rows={8} />}
        empty={
          q ? (
            <EmptyState
              icon={MagnifyingGlassIcon}
              title="No patient found"
              text="Check the spelling, or try the phone number."
              action={addButton(`Add "${q}"`)}
            />
          ) : (
            <EmptyState icon={UsersIcon} title="No patients yet" text="Add the first one. A name and a phone number are enough." />
          )
        }
      >
        {(rows) => (
          <BlurFade className={cn('transition-opacity', search.isPlaceholderData && 'opacity-60')}>
            <DataList
              label="Patients"
              rows={rows}
              rowKey={(p) => p.id}
              columns={COLUMNS}
              phoneRow={(p) => <PatientSummary patient={p} />}
              onOpen={(p) => void navigate(`/patients/${p.id}`)}
            />
            {rows.length >= SEARCH_LIMIT && (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Only the first {SEARCH_LIMIT} are shown. Search to find someone else.
              </p>
            )}
          </BlurFade>
        )}
      </QueryView>

      {adding && (
        <ResponsiveSheet open onOpenChange={setAdding} title="Add patient" description="A name and phone number are enough.">
          <NewPatientForm
            startWith={text.trim()}
            onCancel={() => setAdding(false)}
            onCreated={(patient) => {
              toast.success(`${patient.full_name} added, file ${patient.patient_no}`)
              void navigate(`/patients/${patient.id}`)
            }}
          />
        </ResponsiveSheet>
      )}
    </>
  )
}
