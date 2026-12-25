import { type Payment, PAYMENT_METHODS } from '@/api/money'
import { type Column, DataList } from '@/components/shared/data-list'
import { Money } from '@/components/shared/money'
import { formatDayNear, formatTime } from '@/lib/datetime'
import { cn } from '@/lib/utils'

interface PaymentListProps {
  payments: Payment[]
  /** one day: show the time and the patient. one patient: show the date. */
  of: 'day' | 'patient'
  onOpen: (payment: Payment) => void
}
export function PaymentList({ payments, of, onOpen }: PaymentListProps) {
  const when = (p: Payment) => (of === 'day' ? formatTime(p.paid_at) : formatDayNear(p.paid_at))
  const who = (p: Payment) => (of === 'day' ? p.patient : p.procedure)
  const columns: Column<Payment>[] = [
    { header: of === 'day' ? 'Time' : 'Date', cell: when, className: 'w-28 whitespace-nowrap tabular-nums' },
    ...(of === 'day' ? [{ header: 'Patient', cell: (p: Payment) => <span className="font-medium">{p.patient}</span> }] : []),
    {
      header: 'For',
      cell: (p) => (
        <>
          {p.procedure}
          <Kind payment={p} />
        </>
      ),
    },
    { header: 'By', cell: (p) => PAYMENT_METHODS[p.method] },
    { header: 'Receipt', cell: (p) => p.receipt_no, className: 'tabular-nums text-muted-foreground' },
    { header: 'Amount', cell: (p) => <Amount payment={p} />, align: 'right' },
  ]
  return (
    <DataList
      label="Payments"
      rows={payments}
      rowKey={(p) => p.id}
      columns={columns}
      onOpen={onOpen}
      phoneRow={(p) => (
        <>
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate font-medium">{who(p)}</span>
            <Amount payment={p} />
          </span>
          <span className="block truncate text-sm text-muted-foreground tabular-nums">
            {[when(p), of === 'day' && p.procedure, PAYMENT_METHODS[p.method]].filter(Boolean).join(', ')}
            <Kind payment={p} />
          </span>
        </>
      )}
    />
  )
}

const Amount = ({ payment }: { payment: Payment }) => (
  <Money amount={payment.amount} className={cn('font-medium', payment.voided && 'font-normal text-muted-foreground line-through')} />
)

function Kind({ payment }: { payment: Payment }) {
  if (payment.voided) return <span className="ml-2 font-medium text-destructive">Voided</span>
  if (payment.amount < 0) return <span className="ml-2 font-medium text-warning">Refund</span>
  return null
}
