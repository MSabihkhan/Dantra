import { HandCoinsIcon, ReceiptIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useMe } from '@/api/auth'
import type { Payment } from '@/api/money'
import { type Patient, usePatientStatement } from '@/api/patients'
import { Money } from '@/components/shared/money'
import { EmptyState, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { PaymentList } from '@/features/money/payment-list'
import { PaymentSheet } from '@/features/money/payment-sheet'
import { RefundSheet } from '@/features/money/refund-sheet'
import { TakePaymentSheet } from '@/features/money/take-payment-sheet'
import { useReadOnly } from '@/hooks/use-read-only'
import { can } from '@/lib/permissions'
import { Balance } from './balance'

type Sheet = { kind: 'pay' } | { kind: 'refund'; jobId: number } | { kind: 'payment'; payment: Payment }

/** Owners and receptionists only. */
export function BillTab({ patient }: { patient: Patient }) {
  const me = useMe()
  const readOnly = useReadOnly()
  const query = usePatientStatement(patient.id)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const close = () => setSheet(null)

  return (
    <>
      <QueryView query={query} skeleton={<ListSkeleton rows={4} />}>
        {({ lines, payments }) => {
          if (lines.length === 0 && payments.length === 0) {
            return <EmptyState icon={ReceiptIcon} title="No bill yet" text="It starts when a treatment is added." />
          }
          // Money to give back on one treatment must not hide what is owed on another.
          const owed = lines.reduce((sum, line) => sum + Math.max(line.balance, 0), 0)
          const credit = lines.reduce((sum, line) => sum + Math.max(-line.balance, 0), 0)
          return (
            <div className="grid gap-8">
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div>
                  <p className="text-sm text-muted-foreground">Left to pay</p>
                  <p className="text-3xl font-semibold tracking-tight">
                    <Money amount={owed} />
                  </p>
                  {credit > 0 && (
                    <p className="mt-1 text-sm">
                      <Balance amount={-credit} />
                    </p>
                  )}
                </div>
                {owed > 0 && (
                  <Button size="lg" className="max-md:w-full" disabled={readOnly} onClick={() => setSheet({ kind: 'pay' })}>
                    <HandCoinsIcon />
                    Take payment
                  </Button>
                )}
              </div>

              <section aria-label="Treatments">
                <h2 className="mb-2 text-sm font-medium text-muted-foreground">Treatments</h2>
                <ul className="-mx-4 divide-y border-y bg-card md:mx-0 md:rounded-lg md:border">
                  {lines.map((line) => (
                    <li key={line.job_id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {line.procedure}
                          {line.tooth && <span className="font-normal text-muted-foreground"> tooth {line.tooth}</span>}
                        </p>
                        <p className="text-muted-foreground">
                          Price <Money amount={line.net_price} />, paid <Money amount={line.paid} />
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <Balance amount={line.balance} />
                        {line.balance < 0 && can(me.role, 'money.void') && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={readOnly}
                            onClick={() => setSheet({ kind: 'refund', jobId: line.job_id })}
                          >
                            Refund
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-label="Payments">
                <h2 className="mb-2 text-sm font-medium text-muted-foreground">Payments</h2>
                {payments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing paid yet.</p>
                ) : (
                  <PaymentList payments={payments} of="patient" onOpen={(payment) => setSheet({ kind: 'payment', payment })} />
                )}
              </section>
            </div>
          )
        }}
      </QueryView>
      {sheet?.kind === 'pay' && <TakePaymentSheet patientId={patient.id} onClose={close} />}
      {sheet?.kind === 'refund' && (
        <RefundSheet patientId={patient.id} patientName={patient.full_name} jobId={sheet.jobId} onClose={close} />
      )}
      {sheet?.kind === 'payment' && <PaymentSheet payment={sheet.payment} onPatientPage onClose={close} />}
    </>
  )
}
