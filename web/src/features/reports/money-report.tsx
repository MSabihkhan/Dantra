import { motion } from 'motion/react'
import { useState } from 'react'
import { type MonthlyRow, useMonthlyReport } from '@/api/money'
import { Money } from '@/components/shared/money'
import { QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { todayText } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { fillMonths, monthName } from './report-text'

const MONTHS_SHOWN = 6

/** This month first, then a bar for every month. All branches together. */
export function MoneyReport() {
  const monthly = useMonthlyReport()
  return (
    <QueryView
      query={monthly}
      skeleton={
        <div className="grid gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-56" />
        </div>
      }
    >
      {(rows) => {
        const months = fillMonths(rows, todayText().slice(0, 7))
        const current = months.find((row) => row.month === todayText().slice(0, 7))!
        return (
          <>
            <ThisMonth row={current} />
            <MonthBars months={months} />
          </>
        )
      }}
    </QueryView>
  )
}

function ThisMonth({ row }: { row: MonthlyRow }) {
  return (
    <div className="mb-8 grid gap-4 md:grid-cols-[1.4fr_1fr_1fr] md:items-end">
      <div>
        <p className="text-sm text-muted-foreground">{row.profit < 0 ? 'Loss' : 'Profit'} so far in {monthName(row.month)}</p>
        <Money amount={row.profit} className="text-4xl font-semibold tracking-tight" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:contents">
        <div>
          <p className="text-sm text-muted-foreground">Income</p>
          <Money amount={row.income} className="text-lg font-medium" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Expenses</p>
          <Money amount={row.expense} className="text-lg font-medium" />
        </div>
      </div>
    </div>
  )
}

/** A list with bars: every value is also written, so the bars are only for the eye. */
function MonthBars({ months }: { months: MonthlyRow[] }) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? months : months.slice(0, MONTHS_SHOWN)
  const most = Math.max(1, ...shown.flatMap((row) => [row.income, row.expense]))
  return (
    <section aria-label="Month by month">
      <h3 className="mb-3 text-sm font-medium text-muted-foreground">Month by month</h3>
      <ol className="divide-y border-y">
        {shown.map((row) => (
          <li key={row.month} className="grid gap-2.5 py-4 md:grid-cols-[11rem_1fr] md:gap-6">
            <div className="flex items-baseline justify-between gap-3 md:block">
              <p className="font-medium">{monthName(row.month)}</p>
              <p className={cn('text-sm', row.profit < 0 ? 'text-destructive' : 'text-muted-foreground')}>
                {row.profit < 0 ? 'Loss ' : 'Profit '}
                <Money amount={Math.abs(row.profit)} />
              </p>
            </div>
            <div className="grid content-center gap-2">
              <Bar label="Income" amount={row.income} most={most} className="bg-primary" />
              <Bar label="Expenses" amount={row.expense} most={most} className="bg-muted-foreground/70" />
            </div>
          </li>
        ))}
      </ol>
      {months.length > MONTHS_SHOWN && (
        <Button variant="ghost" className="mt-2" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer months' : `Show all ${months.length} months`}
        </Button>
      )}
    </section>
  )
}

function Bar({ label, amount, most, className }: { label: string; amount: number; most: number; className: string }) {
  // Refunds can make a month's income negative; there is no bar for that, only the figure.
  const share = Math.max(0, amount) / most
  return (
    <div className="grid grid-cols-[4.5rem_1fr_6.5rem] items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span aria-hidden className="h-3">
        {share > 0 && (
          <motion.span
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            style={{ width: `max(3px, ${share * 100}%)`, originX: 0 }}
            className={cn('block h-3 rounded-r-sm', className)}
          />
        )}
      </span>
      <Money amount={amount} className="text-right" />
    </div>
  )
}
