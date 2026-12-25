import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage, hasCode } from '@/api/client'
import { type PaymentMethod, newRequestKey, useRefund } from '@/api/money'
import { usePatientStatement } from '@/api/patients'
import { useBranch } from '@/app/branch'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState, InlineError, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatMoney, parseMoney } from '@/lib/money'
import { MethodField } from './method-field'

interface RefundSheetProps {
  patientId: number
  patientName: string
  /** Chosen at the start: a treatment, or the first one with this name. */
  jobId?: number
  procedure?: string
  startMethod?: PaymentMethod
  onClose: () => void
  onRefunded?: () => void
}
/** Gives money back for one treatment. Owners only. Mount it only while it is open. */
export function RefundSheet({ patientId, patientName, jobId, procedure, startMethod = 'cash', onClose, onRefunded }: RefundSheetProps) {
  const { branch } = useBranch()
  const statement = usePatientStatement(patientId)
  const refund = useRefund()
  const [requestKey] = useState(newRequestKey)
  const [chosenId, setChosenId] = useState<number | null>(jobId ?? null)
  const [text, setText] = useState('')
  const [method, setMethod] = useState(startMethod)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const [problem, setProblem] = useState('')

  const paid = statement.data?.lines.filter((line) => line.paid > 0) ?? []
  // A payment does not say which treatment it was for, only the name. Guess only when it is certain.
  const sameName = paid.filter((line) => line.procedure === procedure)
  const guess = paid.length === 1 ? paid[0] : sameName.length === 1 ? sameName[0] : undefined
  const line = paid.find((l) => l.job_id === chosenId) ?? guess
  const amount = parseMoney(text)
  const errors = {
    line: line ? undefined : 'Choose a treatment.',
    amount: !amount ? 'Write a whole amount.' : line && amount > line.paid ? `Only ${formatMoney(line.paid)} was paid.` : undefined,
    reason: reason.trim() ? undefined : 'Write a reason.',
  }

  async function save() {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setProblem('')
    try {
      await refund.mutateAsync({ branch_id: branch.id, job_id: line!.job_id, amount: amount!, method, reason: reason.trim(), request_key: requestKey })
      toast.success(`${formatMoney(amount!)} given back to ${patientName}`)
      onClose()
      onRefunded?.()
    } catch (error) {
      setProblem(
        hasCode(error, 'day_closed') ? "Today's cash is already closed. Choose another way to give it back."
          : hasCode(error, 'offline') ? 'The connection dropped. Press the button again: it will not be given back twice.' : errorMessage(error),
      )
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Refund"
      description={`${patientName}. Saved with today's date.`}
      footer={
        paid.length > 0 && (
          <Button variant="destructive" disabled={refund.isPending} onClick={() => void save()}>
            {refund.isPending ? 'Saving...' : amount ? `Give back ${formatMoney(amount)}` : 'Give back'}
          </Button>
        )
      }
    >
      <QueryView query={statement} skeleton={<ListSkeleton rows={2} />}>
        {() =>
          paid.length === 0 ? (
            <EmptyState title="Nothing to give back" text="This patient has not paid for any treatment." className="py-8" />
          ) : (
            <div className="grid gap-4">
              <FormField label="Treatment" error={tried ? errors.line : undefined} hint={line && `${formatMoney(line.paid)} paid so far`}>
                {(field) => (
                  <NativeSelect {...field} value={line?.job_id ?? ''} onChange={(e) => setChosenId(Number(e.target.value))}>
                    {!line && <option value="">Choose</option>}
                    {paid.map((l) => (
                      <option key={l.job_id} value={l.job_id}>
                        {[l.procedure, l.tooth && `tooth ${l.tooth}`].filter(Boolean).join(', ')}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </FormField>
              <FormField label="Amount in Rs" error={tried ? errors.amount : undefined}>
                {(field) => <Input {...field} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} />}
              </FormField>
              <MethodField label="How do you give it back?" value={method} onChange={setMethod} />
              <FormField label="Reason" error={tried ? errors.reason : undefined}>
                {(field) => <Input {...field} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />}
              </FormField>
              <InlineError>{problem}</InlineError>
            </div>
          )
        }
      </QueryView>
    </ResponsiveSheet>
  )
}
