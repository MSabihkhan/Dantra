import { HandCoinsIcon, PlusIcon, ReceiptIcon } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  type DailyReport,
  EXPENSE_CATEGORIES,
  type Payment,
  PAYMENT_METHODS,
  useDailyReport,
  useExpenses,
  usePayments,
} from '@/api/money'
import { useBranch } from '@/app/branch'
import { Segmented } from '@/components/shared/choices'
import { DaySwitcher } from '@/components/shared/date-time'
import { NativeSelect } from '@/components/shared/form-field'
import { Money } from '@/components/shared/money'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ListSkeleton, QueryView } from '@/components/shared/states'
import { BlurFade } from '@/components/ui/blur-fade'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/use-now'
import { useReadOnly } from '@/hooks/use-read-only'
import { dateOf, formatDayNear } from '@/lib/datetime'
import { CashDrawer } from './cash-drawer'
import { DuesList } from './dues-list'
import { ExpenseSheet } from './expense-sheet'
import { PaymentList } from './payment-list'
import { PaymentSheet } from './payment-sheet'
import { TakePaymentSheet } from './take-payment-sheet'

/** /money?day=2026-01-04 opens a day, ?view=dues the list of who owes money. */
export default function MoneyPage() {
  const readOnly = useReadOnly()
  const [params, setParams] = useSearchParams()
  /** 'choose' = pick the patient first. */
  const [paying, setPaying] = useState<number | 'choose' | null>(null)
  const today = dateOf(useNow())
  const view = params.get('view') === 'dues' ? 'dues' : 'day'
  const asked = params.get('day') ?? ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today

  function change(key: 'day' | 'view', value: string | null) {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  return (
    <>
      <PageHeader
        title="Money"
        actions={
          <Button disabled={readOnly} onClick={() => setPaying('choose')}>
            <HandCoinsIcon />
            Take payment
          </Button>
        }
      />
      <Segmented
        label="What to show"
        className="mb-4 flex md:inline-flex"
        value={view}
        onChange={(next) => change('view', next === 'day' ? null : next)}
        options={[
          { value: 'day', label: 'Day' },
          { value: 'dues', label: 'Who owes money' },
        ]}
      />
      <BlurFade key={view}>
        {view === 'dues' ? (
          <DuesList onPay={setPaying} />
        ) : (
          <DayView day={day} today={today} onChangeDay={(next) => change('day', next === today ? null : next)} />
        )}
      </BlurFade>
      {paying !== null && <TakePaymentSheet patientId={paying === 'choose' ? undefined : paying} onClose={() => setPaying(null)} />}
    </>
  )
}

function DayView({ day, today, onChangeDay }: { day: string; today: string; onChangeDay: (day: string) => void }) {
  const { branch, branches, setBranch } = useBranch()
  const readOnly = useReadOnly()
  const report = useDailyReport(branch.id, day)
  const payments = usePayments(branch.id, day)
  const expenses = useExpenses(branch.id, day)
  const [opened, setOpened] = useState<Payment | null>(null)
  const [spending, setSpending] = useState(false)
  const isFuture = day > today
  const nearDay = formatDayNear(day)
  const onDay = /^(Today|Yesterday|Tomorrow)$/.test(nearDay) ? nearDay.toLowerCase() : `on ${nearDay}`

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="max-md:w-full">
          <DaySwitcher value={day} onChange={onChangeDay} />
        </div>
        {branches.length > 1 && (
          <div className="max-md:w-full md:min-w-44">
            <NativeSelect aria-label="Branch" value={branch.id} onChange={(e) => setBranch(Number(e.target.value))}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      <div className="grid gap-x-10 gap-y-8 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="lg:order-2">
          <QueryView query={report} skeleton={<Skeleton className="h-64" />}>
            {(data) => (
              <BlurFade key={`${branch.id}/${day}`} className="grid gap-5">
                <Totals report={data} />
                {!isFuture && <CashDrawer day={day} report={data} />}
              </BlurFade>
            )}
          </QueryView>
        </aside>

        <div className="grid grid-cols-1 content-start gap-8">
          <Section title="Payments">
            <QueryView
              query={payments}
              skeleton={<ListSkeleton rows={4} />}
              empty={<EmptyState icon={ReceiptIcon} title={`No payments ${onDay}`} className="py-8" />}
            >
              {(rows) => <PaymentList payments={rows} of="day" onOpen={setOpened} />}
            </QueryView>
          </Section>
          <Section
            title="Expenses"
            action={
              !isFuture && (
                <Button variant="outline" size="sm" disabled={readOnly} onClick={() => setSpending(true)}>
                  <PlusIcon />
                  Add expense
                </Button>
              )
            }
          >
            <QueryView
              query={expenses}
              skeleton={<ListSkeleton rows={2} />}
              empty={<p className="border-t py-4 text-sm text-muted-foreground">No expenses {onDay}.</p>}
            >
              {(rows) => (
                <ul className="-mx-4 divide-y border-y bg-card md:mx-0 md:rounded-lg md:border">
                  {rows.map((row) => (
                    <li key={row.id} className="flex items-baseline justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-medium md:text-sm">{EXPENSE_CATEGORIES[row.category]}</p>
                        <p className="text-sm break-words text-muted-foreground">
                          {[row.description, PAYMENT_METHODS[row.method]].filter(Boolean).join(', ')}
                        </p>
                      </div>
                      <Money amount={row.amount} className="font-medium md:text-sm" />
                    </li>
                  ))}
                </ul>
              )}
            </QueryView>
          </Section>
        </div>
      </div>

      {opened && <PaymentSheet payment={opened} onClose={() => setOpened(null)} />}
      {spending && <ExpenseSheet startDay={day} onClose={() => setSpending(false)} />}
    </>
  )
}

const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section aria-label={title}>
    <div className="mb-2 flex min-h-(--control-sm) items-center justify-between gap-3">
      <h2 className="font-semibold tracking-tight">{title}</h2>
      {action}
    </div>
    {children}
  </section>
)

/** Received is already after refunds: that is how the API counts it. */
function Totals({ report }: { report: DailyReport }) {
  const received = report.money.reduce((sum, row) => sum + row.money_in, 0)
  const spent = report.money.reduce((sum, row) => sum + row.money_out, 0)
  const methods = report.money.filter((row) => row.money_in !== 0)
  return (
    <section aria-label="Totals">
      <p className="text-sm text-muted-foreground">Received</p>
      <p className="text-3xl font-semibold tracking-tight">
        <Money amount={received} />
      </p>
      {methods.length > 0 && (
        <dl className="mt-3 grid gap-1.5 text-sm">
          {methods.map((row) => (
            <div key={row.method} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{PAYMENT_METHODS[row.method]}</dt>
              <dd>
                <Money amount={row.money_in} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <dl className="mt-3 grid gap-1.5 border-t pt-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Spent</dt>
          <dd>
            <Money amount={spent} />
          </dd>
        </div>
        <div className="flex justify-between gap-3 font-medium">
          <dt>Left after expenses</dt>
          <dd>
            <Money amount={received - spent} />
          </dd>
        </div>
      </dl>
    </section>
  )
}
