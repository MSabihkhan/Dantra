import { CaretRightIcon, PrinterIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { type Payment, PAYMENT_METHODS, useReceipt, useVoidPayment } from '@/api/money'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatDayTime } from '@/lib/datetime'
import { formatMoney } from '@/lib/money'
import { can } from '@/lib/permissions'
import { ReceiptView } from './receipt'
import { RefundSheet } from './refund-sheet'

interface PaymentSheetProps {
  payment: Payment
  /** Hide the link when already on the patient's page. */
  onPatientPage?: boolean
  onClose: () => void
}
/** One payment: its receipt, and for the owner void and refund. Mount it only while it is open. */
export function PaymentSheet({ payment, onPatientPage, onClose }: PaymentSheetProps) {
  const me = useMe()
  const readOnly = useReadOnly()
  const receipt = useReceipt(payment.voided ? undefined : payment.receipt_no)
  const voidPayment = useVoidPayment()
  const [sheet, setSheet] = useState<'void' | 'refund' | null>(null)
  const isRefund = payment.amount < 0
  const what = isRefund ? 'refund' : 'payment'
  const canCorrect = can(me.role, 'money.void') && !readOnly && !payment.voided

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={payment.patient}
      description={`${isRefund ? 'Refund' : 'Receipt'} ${payment.receipt_no}, ${formatDayTime(payment.paid_at)}`}
      desktop="side"
      footer={
        !payment.voided && (
          <Button disabled={!receipt.data} onClick={() => window.print()}>
            <PrinterIcon />
            Print
          </Button>
        )
      }
    >
      <div className="grid gap-5">
        {payment.voided ? (
          <div className="rounded-lg bg-muted px-3 py-2.5 text-sm">
            <p className="font-medium">
              This {what} was voided. It does not count.
            </p>
            <p className="mt-1">
              {payment.procedure}, {formatMoney(Math.abs(payment.amount))}, {PAYMENT_METHODS[payment.method]}
            </p>
            {payment.void_reason && <p className="mt-1 text-muted-foreground">Reason: {payment.void_reason}</p>}
          </div>
        ) : (
          <QueryView query={receipt} skeleton={<ListSkeleton rows={3} />}>
            {(data) => <ReceiptView receipt={data} />}
          </QueryView>
        )}
        {!onPatientPage && (
          <Button asChild variant="ghost" className="justify-between px-2">
            <Link to={`/patients/${payment.patient_id}?tab=bill`}>
              Open patient's bill
              <CaretRightIcon />
            </Link>
          </Button>
        )}
        {canCorrect && (
          <div className="grid gap-4 border-t pt-4 text-sm">
            {!isRefund && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-muted-foreground">The patient gets money back.</p>
                <Button variant="outline" onClick={() => setSheet('refund')}>
                  Refund
                </Button>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="text-muted-foreground">It was entered by mistake.</p>
              <Button variant="destructive" onClick={() => setSheet('void')}>
                Void {what}
              </Button>
            </div>
          </div>
        )}
      </div>

      <ConfirmSheet
        open={sheet === 'void'}
        onOpenChange={(open) => !open && setSheet(null)}
        title={`Void this ${what}?`}
        description={`${payment.procedure}, ${formatMoney(Math.abs(payment.amount))}. It stays in the list but no longer counts. This cannot be undone.`}
        reasonLabel="Reason, for example: wrong patient"
        confirmLabel={`Void ${what}`}
        destructive
        onConfirm={async (reason) => {
          await voidPayment.mutateAsync({ id: payment.id, reason })
          toast.success(isRefund ? 'Refund voided' : 'Payment voided')
          onClose()
        }}
      />
      {sheet === 'refund' && (
        <RefundSheet
          patientId={payment.patient_id}
          patientName={payment.patient}
          procedure={payment.procedure}
          startMethod={payment.method}
          onClose={() => setSheet(null)}
          onRefunded={onClose}
        />
      )}
    </ResponsiveSheet>
  )
}
