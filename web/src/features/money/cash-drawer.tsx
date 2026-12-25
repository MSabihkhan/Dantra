import { LockSimpleIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { type Closing, type DailyReport, useCloseCash } from '@/api/money'
import { useBranch } from '@/app/branch'
import { FormField } from '@/components/shared/form-field'
import { Money } from '@/components/shared/money'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatDayNear } from '@/lib/datetime'
import { orNull } from '@/lib/forms'
import { formatMoney, parseMoney } from '@/lib/money'
import { cn } from '@/lib/utils'
import { drawerResult } from './amounts'

/** Whether the cash of this day was counted, and the button to do it. */
export function CashDrawer({ day, report }: { day: string; report: DailyReport }) {
  const readOnly = useReadOnly()
  const [counting, setCounting] = useState(false)
  const cash = report.money.find((row) => row.method === 'cash')
  const { closing } = report
  return (
    <section aria-label="Cash drawer" className="border-t pt-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-medium">
        Cash drawer
        {closing && (
          <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
            <LockSimpleIcon className="size-3.5" aria-hidden />
            closed
          </span>
        )}
      </h2>
      {closing ? (
        <ClosingResult closing={closing} />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">Count the cash at the end of the day.</p>
          <Button variant="outline" className="w-full" disabled={readOnly} onClick={() => setCounting(true)}>
            Close the cash drawer
          </Button>
        </>
      )}
      {counting && (
        <CloseCashSheet day={day} cashIn={cash?.money_in ?? 0} cashOut={cash?.money_out ?? 0} onClose={() => setCounting(false)} />
      )}
    </section>
  )
}

function ClosingResult({ closing }: { closing: Closing }) {
  return (
    <dl className="grid gap-1 text-sm">
      <Row label="Should be there" amount={closing.expected_cash} />
      <Row label="Counted" amount={closing.counted_cash} />
      <Difference difference={closing.difference} />
    </dl>
  )
}

const Row = ({ label, amount }: { label: string; amount: number }) => (
  <div className="flex justify-between gap-3">
    <dt className="text-muted-foreground">{label}</dt>
    <dd>
      <Money amount={amount} />
    </dd>
  </div>
)

function Difference({ difference }: { difference: number }) {
  const { label, ok } = drawerResult(difference)
  return (
    <div className={cn('flex justify-between gap-3 font-medium', ok ? 'text-status-completed' : 'text-destructive')}>
      <dt>{label}</dt>
      <dd>{ok ? 'Rs 0 off' : <Money amount={Math.abs(difference)} />}</dd>
    </div>
  )
}

interface CloseCashSheetProps {
  day: string
  cashIn: number
  cashOut: number
  onClose: () => void
}
function CloseCashSheet({ day, cashIn, cashOut, onClose }: CloseCashSheetProps) {
  const { branch } = useBranch()
  const close = useCloseCash()
  const [openingText, setOpeningText] = useState('')
  const [countedText, setCountedText] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [problem, setProblem] = useState('')
  const opening = parseMoney(openingText)
  const counted = parseMoney(countedText)
  const expected = (opening ?? 0) + cashIn - cashOut

  async function save() {
    setTried(true)
    if (opening === null || counted === null) return
    setProblem('')
    try {
      const closing = await close.mutateAsync({
        branch_id: branch.id,
        day,
        opening_cash: opening,
        counted_cash: counted,
        note: orNull(note),
      })
      const { label, ok } = drawerResult(closing.difference)
      toast.success(ok ? `Drawer closed. ${label}.` : `Drawer closed. ${label} ${formatMoney(Math.abs(closing.difference))}.`)
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  const amountHint = 'Write a whole amount. 0 is fine.'
  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Close the cash drawer"
      description={`${formatDayNear(day)}, ${branch.name}`}
      footer={
        <Button disabled={close.isPending} onClick={() => void save()}>
          {close.isPending ? 'Saving...' : 'Close the drawer'}
        </Button>
      }
    >
      <div className="grid gap-4">
        <FormField label="Cash in the drawer in the morning" error={tried && opening === null ? amountHint : undefined}>
          {(field) => <Input {...field} inputMode="numeric" placeholder="0" value={openingText} onChange={(e) => setOpeningText(e.target.value)} />}
        </FormField>
        <FormField label="Cash you counted now" error={tried && counted === null ? amountHint : undefined}>
          {(field) => <Input {...field} inputMode="numeric" placeholder="0" value={countedText} onChange={(e) => setCountedText(e.target.value)} />}
        </FormField>
        <dl className="grid gap-1 rounded-lg bg-muted px-3 py-2.5 text-sm" aria-live="polite">
          <Row label="Morning cash" amount={opening ?? 0} />
          <Row label="Cash received" amount={cashIn} />
          <Row label="Cash spent" amount={-cashOut} />
          {opening !== null && (
            <div className="mt-1 border-t pt-1">
              <Row label="Should be there" amount={expected} />
            </div>
          )}
          {opening !== null && counted !== null && <Difference difference={counted - expected} />}
        </dl>
        <FormField label="Note" optional>
          {(field) => <Input {...field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />}
        </FormField>
        <p className="text-sm text-muted-foreground">
          After closing, no cash can be added or changed for this day. This cannot be undone.
        </p>
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
