import { CheckCircleIcon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { useMe } from '@/api/auth'
import { type Due, useDues } from '@/api/money'
import { type Column, DataList } from '@/components/shared/data-list'
import { Money } from '@/components/shared/money'
import { Phone } from '@/components/shared/phone'
import { EmptyState, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { followupMessage } from '@/features/followups/followup-text'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatPhone } from '@/lib/phone'

/** Everyone who still owes money, the largest amount first. */
export function DuesList({ onPay }: { onPay: (patientId: number) => void }) {
  const me = useMe()
  const query = useDues()
  const readOnly = useReadOnly()

  const name = (due: Due) => (
    <Link
      to={`/patients/${due.patient_id}?tab=bill`}
      className="-my-2 inline-block max-w-full truncate rounded-md py-2 align-top font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {due.full_name}
    </Link>
  )
  const contact = (due: Due) => (
    <Phone phone={due.phone} name={due.full_name} variant="icons" message={followupMessage('dues', due.full_name, me.clinic.name)} />
  )
  const payButton = (due: Due) => (
    <Button variant="secondary" className="max-md:flex-1" disabled={readOnly} onClick={() => onPay(due.patient_id)}>
      Take payment
    </Button>
  )
  const columns: Column<Due>[] = [
    { header: 'Patient', cell: name },
    { header: 'Phone', cell: (due) => formatPhone(due.phone), className: 'tabular-nums' },
    { header: 'Owes', cell: (due) => <Money amount={due.owed} className="font-medium" />, align: 'right' },
    {
      header: 'Contact and pay',
      align: 'right',
      cell: (due) => (
        <div className="-my-1 flex justify-end gap-2">
          {contact(due)}
          {payButton(due)}
        </div>
      ),
    },
  ]

  return (
    <QueryView
      query={query}
      skeleton={<ListSkeleton rows={6} />}
      empty={<EmptyState icon={CheckCircleIcon} title="Nobody owes money" text="Every bill is paid." />}
    >
      {(dues) => (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {dues.length} {dues.length === 1 ? 'patient owes' : 'patients owe'}{' '}
            <Money amount={dues.reduce((sum, due) => sum + due.owed, 0)} className="font-medium text-foreground" /> in all branches.
          </p>
          <DataList
            label="Patients who owe money"
            rows={dues}
            rowKey={(due) => due.patient_id}
            columns={columns}
            phoneRow={(due) => (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">{name(due)}</div>
                  <Money amount={due.owed} className="font-medium" />
                </div>
                <div className="mt-2 flex gap-2">
                  {payButton(due)}
                  {contact(due)}
                </div>
              </>
            )}
          />
        </>
      )}
    </QueryView>
  )
}
