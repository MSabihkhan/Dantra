import { createPortal } from 'react-dom'
import { PAYMENT_METHODS, type Receipt } from '@/api/money'
import { formatDay, formatTime, todayText } from '@/lib/datetime'
import { formatMoney } from '@/lib/money'
import './receipt.css'

/** The receipt on screen, and the same receipt ready for the printer. */
export function ReceiptView({ receipt }: { receipt: Receipt }) {
  return (
    <>
      <div className="rounded-lg border bg-background p-4 text-sm">
        <ReceiptText receipt={receipt} />
      </div>
      {createPortal(
        <div className="receipt-paper" aria-hidden>
          <ReceiptText receipt={receipt} />
        </div>,
        document.body,
      )}
    </>
  )
}

/** A paper receipt always needs the year. */
const printDate = (at: string) => {
  const year = at.slice(0, 4)
  const day = formatDay(at)
  return day.endsWith(year) ? day : `${day} ${year}`
}

/** No colours here: it also goes to black and white printers. */
function ReceiptText({ receipt }: { receipt: Receipt }) {
  const isRefund = receipt.total < 0
  const left = receipt.lines.reduce((sum, line) => sum + Math.max(line.balance, 0), 0)
  return (
    <>
      <p className="font-semibold">{receipt.clinic}</p>
      <p>
        {isRefund ? 'Refund' : 'Receipt'} {receipt.receipt_no}
      </p>
      <p className="tabular-nums">
        {printDate(receipt.paid_at)}, {formatTime(receipt.paid_at)}
      </p>
      <p className="mt-2 font-medium">{receipt.patient}</p>
      <ul className="my-2 border-y border-dashed border-current/40 py-2">
        {receipt.lines.map((line, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">
              {line.procedure}
              {line.tooth && `, tooth ${line.tooth}`}
            </span>
            <span className="shrink-0 tabular-nums">{formatMoney(Math.abs(line.amount))}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between gap-3 text-[1.15em] font-semibold">
        <span>{isRefund ? 'Given back' : 'Paid'}</span>
        <span className="tabular-nums">{formatMoney(Math.abs(receipt.total))}</span>
      </p>
      <p className="flex justify-between gap-3">
        <span>By</span>
        <span>{PAYMENT_METHODS[receipt.method]}</span>
      </p>
      {/* Only the treatments above, and as it is today: the API does not keep the balance of that day. */}
      <p className="flex justify-between gap-3">
        <span>Left to pay for this, {formatDay(todayText())}</span>
        <span className="shrink-0 tabular-nums">{formatMoney(left)}</span>
      </p>
    </>
  )
}
