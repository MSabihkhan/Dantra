import { CheckCircleIcon, PrinterIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { errorMessage, hasCode } from '@/api/client'
import { type PaymentMethod, type Receipt, newRequestKey, useDailyReport, useTakePayment } from '@/api/money'
import { usePatient, usePatientStatement } from '@/api/patients'
import { useBranch } from '@/app/branch'
import { Money } from '@/components/shared/money'
import { FormField } from '@/components/shared/form-field'
import { PatientPicker, PatientSummary } from '@/components/shared/patient-picker'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState, InlineError, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { todayText } from '@/lib/datetime'
import { orNull } from '@/lib/forms'
import { formatMoney } from '@/lib/money'
import { readAmounts } from './amounts'
import { MethodField } from './method-field'
import { ReceiptView } from './receipt'

interface TakePaymentSheetProps {
  /** Leave out to choose the patient first. */
  patientId?: number
  onClose: () => void
}

/** Patient, amounts, method, receipt: one sheet from start to end. Mount it only while it is open. */
export function TakePaymentSheet({ patientId: startId, onClose }: TakePaymentSheetProps) {
  const { branch, branches } = useBranch()
  const [patientId, setPatientId] = useState(startId)
  const patient = usePatient(patientId)
  const statement = usePatientStatement(patientId)
  const today = useDailyReport(branch.id, todayText())
  const cashClosed = !!today.data?.closing
  const pay = useTakePayment()
  const [requestKey] = useState(newRequestKey)
  const [typed, setTyped] = useState<Record<number, string>>({})
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [reference, setReference] = useState('')
  const [problem, setProblem] = useState('')
  const [receipt, setReceipt] = useState<Receipt | null>(null)

  const open = statement.data?.lines.filter((line) => line.balance > 0) ?? []
  const owed = open.reduce((sum, line) => sum + line.balance, 0)
  const { lines, total, errors } = readAmounts(open, typed)
  const ready = total > 0 && Object.keys(errors).length === 0

  async function save() {
    setProblem('')
    try {
      setReceipt(
        await pay.mutateAsync({
          branch_id: branch.id,
          method,
          reference: method === 'cash' ? null : orNull(reference),
          request_key: requestKey,
          lines,
        }),
      )
    } catch (error) {
      setProblem(
        hasCode(error, 'day_closed')
          ? "Today's cash is already closed. Choose card, bank transfer or mobile wallet."
          : hasCode(error, 'offline')
            ? 'The connection dropped. Press the button again: if the payment was already saved, you will just see its receipt.'
            : errorMessage(error),
      )
      // Someone else may have taken a payment meanwhile. After a dropped connection the amounts stay, to press again.
      if (!hasCode(error, 'offline')) void statement.refetch()
    }
  }

  const footer = receipt ? (
    <>
      <Button variant="outline" onClick={() => window.print()} className="max-md:order-2">
        <PrinterIcon />
        Print
      </Button>
      <Button onClick={onClose}>Done</Button>
    </>
  ) : (
    patientId !== undefined &&
    open.length > 0 && (
      <Button size="lg" disabled={!ready || pay.isPending || (method === 'cash' && cashClosed)} onClick={() => void save()}>
        {pay.isPending ? 'Saving...' : ready ? `Take ${formatMoney(total)}` : 'Write an amount'}
      </Button>
    )
  )

  return (
    <ResponsiveSheet
      open
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title={receipt ? 'Payment saved' : 'Take payment'}
      description={receipt ? undefined : branches.length > 1 ? `Today, ${branch.name}` : "Saved with today's date"}
      desktop="side"
      footer={footer}
    >
      {receipt ? (
        <div className="grid gap-4">
          <p role="status" className="flex items-center gap-2 font-medium">
            <CheckCircleIcon weight="fill" className="size-6 text-primary" aria-hidden />
            <span>
              <Money amount={receipt.total} /> received
            </span>
          </p>
          <ReceiptView receipt={receipt} />
        </div>
      ) : patientId === undefined ? (
        <PatientPicker onPick={(p) => setPatientId(p.id)} />
      ) : (
        <div className="grid gap-5">
          <QueryView query={patient} skeleton={<ListSkeleton rows={1} />}>
            {(data) => (
              <div className="flex items-start justify-between gap-3 border-b pb-4">
                <PatientSummary patient={data} />
                {startId === undefined && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPatientId(undefined)
                      setTyped({})
                      setProblem('')
                    }}
                  >
                    Change
                  </Button>
                )}
              </div>
            )}
          </QueryView>
          <QueryView query={statement} skeleton={<ListSkeleton rows={2} />}>
            {() =>
              open.length === 0 ? (
                <EmptyState icon={CheckCircleIcon} title="Nothing to pay" text="This patient has no open balance." className="py-8" />
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm">
                        Owes <Money amount={owed} className="font-semibold" />
                      </p>
                      <Button
                        variant="secondary"
                        onClick={() => setTyped(Object.fromEntries(open.map((line) => [line.job_id, String(line.balance)])))}
                      >
                        Pay all
                      </Button>
                    </div>
                    <ul className="mt-2 divide-y border-y">
                      {open.map((line) => (
                        <li key={line.job_id} className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-start gap-x-3 py-3">
                          <div className="min-w-0 text-sm">
                            <p className="font-medium">
                              {line.procedure}
                              {line.tooth && <span className="font-normal text-muted-foreground"> tooth {line.tooth}</span>}
                            </p>
                            <p className="text-muted-foreground">
                              <Money amount={line.balance} /> left
                            </p>
                            {errors[line.job_id] && <p className="text-destructive">{errors[line.job_id]}</p>}
                          </div>
                          <Input
                            inputMode="numeric"
                            placeholder="0"
                            aria-label={`Rupees for ${line.procedure}${line.tooth ? ` tooth ${line.tooth}` : ''}`}
                            aria-invalid={!!errors[line.job_id]}
                            className="text-right tabular-nums"
                            value={typed[line.job_id] ?? ''}
                            onChange={(e) => setTyped({ ...typed, [line.job_id]: e.target.value })}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                  <MethodField label="How do they pay?" value={method} onChange={setMethod} />
                  {method === 'cash' && cashClosed && (
                    <p className="text-sm text-warning">Today's cash is already closed. Choose card, bank transfer or mobile wallet.</p>
                  )}
                  {method !== 'cash' && (
                    <FormField label="Reference number" optional hint="From the card slip, bank or wallet message.">
                      {(field) => <Input {...field} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={300} autoComplete="off" />}
                    </FormField>
                  )}
                  <InlineError>{problem}</InlineError>
                </>
              )
            }
          </QueryView>
        </div>
      )}
    </ResponsiveSheet>
  )
}
