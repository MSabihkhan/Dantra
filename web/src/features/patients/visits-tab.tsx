import { CalendarBlankIcon } from '@phosphor-icons/react'
import { type PatientVisit, usePatientVisits } from '@/api/patients'
import { type Column, DataList } from '@/components/shared/data-list'
import { EmptyState, ListSkeleton, QueryView } from '@/components/shared/states'
import { StatusBadge } from '@/components/shared/status-badge'
import { formatDayTime, nowText } from '@/lib/datetime'

const reason = (visit: PatientVisit) =>
  visit.kind === 'checkup' ? (visit.complaint ? `Checkup: ${visit.complaint}` : 'Checkup') : visit.treatments || 'Treatment'

const COLUMNS: Column<PatientVisit>[] = [
  {
    header: 'When',
    cell: (v) => <span className="font-medium whitespace-nowrap">{formatDayTime(v.starts_at)}</span>,
    className: 'w-56 tabular-nums',
  },
  {
    header: 'For',
    cell: (v) => (
      <>
        {reason(v)}
        {v.notes && <p className="mt-0.5 line-clamp-2 max-w-[60ch] text-muted-foreground">{v.notes}</p>}
      </>
    ),
  },
  { header: 'Dentist', cell: (v) => v.dentist, className: 'w-48' },
  { header: 'Status', cell: (v) => <StatusBadge status={v.status} />, className: 'w-32' },
]

export function VisitsTab({ patientId, onOpen }: { patientId: number; onOpen: (visitId: number) => void }) {
  const query = usePatientVisits(patientId)
  return (
    <QueryView
      query={query}
      skeleton={<ListSkeleton rows={4} />}
      empty={<EmptyState icon={CalendarBlankIcon} title="No visits yet" text="Use Book a visit above for the first one." />}
    >
      {(visits) => {
        const now = nowText()
        const isNext = (v: PatientVisit) => v.ends_at >= now && ['booked', 'confirmed', 'arrived'].includes(v.status)
        const next = visits.filter(isNext).reverse() // soonest first
        const rest = visits.filter((v) => !isNext(v))
        return (
          <div className="grid gap-6">
            {next.length > 0 && <VisitList title="Coming up" visits={next} onOpen={onOpen} />}
            {rest.length > 0 && <VisitList title="Earlier and cancelled" visits={rest} onOpen={onOpen} />}
          </div>
        )
      }}
    </QueryView>
  )
}

function VisitList({ title, visits, onOpen }: { title: string; visits: PatientVisit[]; onOpen: (id: number) => void }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h2>
      <DataList
        label={title}
        rows={visits}
        rowKey={(v) => v.id}
        columns={COLUMNS}
        onOpen={(v) => onOpen(v.id)}
        phoneRow={(v) => (
          <>
            <span className="flex items-start justify-between gap-2">
              <span className="font-medium tabular-nums">{formatDayTime(v.starts_at)}</span>
              <StatusBadge status={v.status} />
            </span>
            <span className="block text-sm">{reason(v)}</span>
            <span className="block text-sm text-muted-foreground">{v.dentist}</span>
            {v.notes && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{v.notes}</span>}
          </>
        )}
      />
    </section>
  )
}
