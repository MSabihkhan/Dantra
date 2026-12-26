import { CalendarPlusIcon, NotePencilIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { type Me, useMe } from '@/api/auth'
import { hasCode } from '@/api/client'
import { type Patient, usePatient } from '@/api/patients'
import { Segmented } from '@/components/shared/choices'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { PageHeader } from '@/components/shared/page-header'
import { Phone } from '@/components/shared/phone'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/states'
import { BlurFade } from '@/components/ui/blur-fade'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { VisitSheet } from '@/features/visits/visit-sheet'
import { useReadOnly } from '@/hooks/use-read-only'
import { ageFrom } from '@/lib/datetime'
import { can } from '@/lib/permissions'
import { BillTab } from './bill-tab'
import { ChartTab } from './chart-tab'
import { EditPatientSheet } from './edit-patient-sheet'
import { FilesTab } from './files-tab'
import { PortalLinkButton } from './portal-link'
import { TreatmentsTab } from './treatments-tab'
import { VisitsTab } from './visits-tab'

type Tab = 'visits' | 'treatments' | 'teeth' | 'files' | 'bill'

const tabsFor = (role: Me['role']): { value: Tab; label: string }[] => [
  { value: 'visits', label: 'Visits' },
  { value: 'treatments', label: 'Treatments' },
  ...(can(role, 'clinical.write') ? [{ value: 'teeth' as const, label: 'Teeth' }] : []),
  { value: 'files', label: 'Files' },
  ...(can(role, 'money.use') ? [{ value: 'bill' as const, label: 'Bill' }] : []),
]

/** /patients/12?tab=bill opens a section, &visit=34 opens a visit. */
export default function PatientPage() {
  const id = Number(useParams().id)
  return Number.isSafeInteger(id) && id > 0 ? <LoadPatient key={id} id={id} /> : <NoSuchPatient />
}

const NoSuchPatient = () => (
  <>
    <PageHeader title="Patient" backTo="/patients" />
    <EmptyState
      title="Patient not found"
      text="Search for them in the patient list."
      action={
        <Button asChild>
          <Link to="/patients">Open patients</Link>
        </Button>
      }
    />
  </>
)

function LoadPatient({ id }: { id: number }) {
  const query = usePatient(id)
  if (query.data) return <PatientView patient={query.data} />
  if (hasCode(query.error, 'not_found')) return <NoSuchPatient />
  return (
    <>
      <PageHeader title="Patient" backTo="/patients" />
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <Skeleton className="mb-3 h-11" />
          <Skeleton className="mb-6 h-11" />
          <ListSkeleton rows={4} />
        </>
      )}
    </>
  )
}

function PatientView({ patient }: { patient: Patient }) {
  const me = useMe()
  const readOnly = useReadOnly()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(false)
  const tabs = tabsFor(me.role)
  const tab = tabs.find((t) => t.value === params.get('tab'))?.value ?? 'visits'
  const visitId = Number(params.get('visit')) || null

  function change(key: 'tab' | 'visit', value: string | null, replace = true) {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace, preventScrollReset: true })
  }

  const about = [
    `File ${patient.patient_no}`,
    patient.date_of_birth && `${ageFrom(patient.date_of_birth)} years`,
    patient.gender && patient.gender !== 'other' && (patient.gender === 'male' ? 'Male' : 'Female'),
  ].filter(Boolean)

  return (
    <>
      <PageHeader
        title={patient.full_name}
        subtitle={<span className="tabular-nums">{about.join(', ')}</span>}
        backTo="/patients"
        actions={
          <Button variant="outline" disabled={readOnly} onClick={() => setEditing(true)}>
            <NotePencilIcon />
            Edit
          </Button>
        }
      />
      <div className="mb-6 grid gap-3">
        <MedicalAlert text={patient.medical_alerts} variant="box" className="text-base" />
        <div className="grid gap-2 md:flex md:items-center">
          <Button asChild={!readOnly} disabled={readOnly} size="lg" className="md:order-first">
            {readOnly ? (
              <>Book a visit</>
            ) : (
              <Link to={`/new?patient=${patient.id}`}>
                <CalendarPlusIcon />
                Book a visit
              </Link>
            )}
          </Button>
          <Phone
            phone={patient.phone}
            name={patient.full_name}
            message={`Assalam o Alaikum ${patient.full_name.split(' ')[0]}, this is ${me.clinic.name}.`}
          />
          <PortalLinkButton patient={patient} />
        </div>
        {!patient.contact_consent && (
          <p className="text-sm text-muted-foreground">Has not agreed to calls and messages yet. Ask at the next visit.</p>
        )}
      </div>

      <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
        <Segmented
          label="Section"
          className="min-w-full md:min-w-0"
          value={tab}
          onChange={(next) => change('tab', next === 'visits' ? null : next)}
          options={tabs}
        />
      </div>
      <BlurFade key={tab}>
        {tab === 'visits' && <VisitsTab patientId={patient.id} onOpen={(id) => change('visit', String(id), false)} />}
        {tab === 'treatments' && <TreatmentsTab patient={patient} />}
        {tab === 'teeth' && <ChartTab patient={patient} />}
        {tab === 'files' && <FilesTab patientId={patient.id} />}
        {tab === 'bill' && <BillTab patient={patient} />}
      </BlurFade>

      {visitId && <VisitSheet visitId={visitId} onClose={() => change('visit', null)} />}
      {editing && <EditPatientSheet patient={patient} onClose={() => setEditing(false)} />}
    </>
  )
}
