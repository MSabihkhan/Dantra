import { useState } from 'react'
import { type PilotReport as Numbers, usePilotReport } from '@/api/admin'
import { ChoiceChip } from '@/components/shared/choices'
import { DatePicker } from '@/components/shared/date-time'
import { FormField } from '@/components/shared/form-field'
import { EmptyState, QueryView } from '@/components/shared/states'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDay, todayText } from '@/lib/datetime'
import { noShowPercent, type Period, periodDays, sortStops, type Stop } from './report-text'

const PERIODS: { value: Period; label: string }[] = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'custom', label: 'Choose days' },
]

/** Is the system helping? Visits, no-shows and the double-bookings it stopped. */
export function PilotReport() {
  const today = todayText()
  const [period, setPeriod] = useState<Period>('month')
  const [custom, setCustom] = useState(() => periodDays('month', today))
  const days = period === 'custom' ? custom : periodDays(period, today)
  const report = usePilotReport(days.from, days.to)

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Period">
        {PERIODS.map(({ value, label }) => (
          <ChoiceChip
            key={value}
            selected={period === value}
            onClick={() => {
              if (value === 'custom') setCustom(days)
              setPeriod(value)
            }}
          >
            {label}
          </ChoiceChip>
        ))}
      </div>
      {period === 'custom' ? (
        <div className="mb-6 grid max-w-md grid-cols-2 gap-3">
          <FormField label="From">
            {(field) => (
              <DatePicker
                {...field}
                className="w-full"
                value={custom.from}
                max={today}
                onChange={(from) => setCustom({ from, to: custom.to < from ? from : custom.to })}
              />
            )}
          </FormField>
          <FormField label="To">
            {(field) => <DatePicker {...field} className="w-full" value={custom.to} min={custom.from} max={today} onChange={(to) => setCustom({ ...custom, to })} />}
          </FormField>
        </div>
      ) : (
        <p className="mb-6 text-sm text-muted-foreground">
          {formatDay(days.from)} to {formatDay(days.to)}
        </p>
      )}
      <QueryView query={report} skeleton={<Skeleton className="h-72" />}>
        {(numbers) =>
          numbers.visits === 0 && numbers.refusals.length === 0 ? (
            <EmptyState title="No visits in these days" text="Choose other days." />
          ) : (
            <PilotNumbers numbers={numbers} />
          )
        }
      </QueryView>
    </>
  )
}

function PilotNumbers({ numbers }: { numbers: Numbers }) {
  const noShows = noShowPercent(numbers)
  const open = numbers.visits - numbers.completed - numbers.no_shows - numbers.cancelled
  const { double, other } = sortStops(numbers.refusals)
  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <dl className="divide-y border-y">
        <Figure label="Visits booked for these days" value={numbers.visits} />
        <Figure label="Completed" value={numbers.completed} />
        <Figure
          label="Patients who did not come"
          value={noShows === null ? 0 : `${noShows}%`}
          text={noShows === null ? 'No finished visits yet' : `${numbers.no_shows} of the ${numbers.completed + numbers.no_shows} who were expected`}
        />
        <Figure label="Cancelled" value={numbers.cancelled} />
        {open > 0 && <Figure label="Not marked yet" value={open} text="Still to come today, or nobody marked them" />}
        <Figure label="Booked anyway" value={numbers.overrides} text="Staff wrote a reason, for example an emergency" />
      </dl>
      <div className="grid content-start gap-8">
        <Stops title="Double-bookings stopped" text="Times the system said no before two visits could clash." none="None in these days." stops={double} />
        {other.length > 0 && <Stops title="Other bookings stopped" stops={other} />}
      </div>
    </div>
  )
}

function Figure({ label, value, text }: { label: string; value: number | string; text?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt>
        {label}
        {text && <span className="block text-sm text-muted-foreground">{text}</span>}
      </dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function Stops({ title, text, none, stops }: { title: string; text?: string; none?: string; stops: Stop[] }) {
  const total = stops.reduce((sum, stop) => sum + stop.count, 0)
  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-medium">{title}</h3>
        <span className="text-xl font-semibold tabular-nums">{total}</span>
      </div>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
      {stops.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{none}</p>
      ) : (
        <ul className="mt-3 divide-y border-y text-sm">
          {stops.map((stop) => (
            <li key={stop.code} className="flex justify-between gap-4 py-2.5">
              <span>{stop.label}</span>
              <span className="font-medium tabular-nums">{stop.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
