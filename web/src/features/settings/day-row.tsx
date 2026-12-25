import { CaretDownIcon, CoffeeIcon, CopyIcon, XIcon } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import { Fragment, useId } from 'react'
import { TimeInput } from '@/components/shared/date-time'
import { Button } from '@/components/ui/button'
import { formatTime } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { SwitchRow } from './parts'
import { addBreak, describeDay, endsNextDay, hoursForNewDay, type Shift, type Week } from './week'

interface DayRowProps {
  name: string
  week: Week
  day: number
  open: boolean
  wrong?: string
  onToggle: () => void
  onChange: (shifts: Shift[]) => void
  onCopy: () => void
}
/** One day as a line of text. Tap it to change the times. */
export function DayRow({ name, week, day, open, wrong, onToggle, onChange, onCopy }: DayRowProps) {
  const id = useId()
  const shifts = week[day]
  const withBreak = shifts.length > 0 ? addBreak(shifts) : null
  const change = (index: number, part: Partial<Shift>) => onChange(shifts.map((shift, i) => (i === index ? { ...shift, ...part } : shift)))

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="grid min-h-14 w-full grid-cols-[6.5rem_1fr_auto] items-center gap-2 px-4 py-2.5 text-left text-sm transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted"
      >
        <span className="font-medium">{name}</span>
        <span className={cn('tabular-nums', shifts.length === 0 && 'text-muted-foreground', wrong && 'text-destructive')}>
          {wrong ??
            (shifts.length === 0
              ? describeDay([])
              : shifts.map((shift, i) => (
                  <span key={i} className="block sm:inline">
                    {describeDay([shift])}
                    {i < shifts.length - 1 && <span className="max-sm:sr-only">, </span>}
                  </span>
                )))}
        </span>
        <CaretDownIcon className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <motion.div id={id} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="grid gap-3 px-4 pt-1 pb-5">
          <SwitchRow label={`Works on ${name}`} checked={shifts.length > 0} onChange={(on) => onChange(on ? hoursForNewDay(week, day) : [])} />
          {shifts.map((shift, i) => (
            <Fragment key={i}>
              {i > 0 && shifts[i - 1].end && shift.start > shifts[i - 1].end && (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <CoffeeIcon className="size-4" aria-hidden />
                  Break {formatTime(shifts[i - 1].end)} to {formatTime(shift.start)}
                </p>
              )}
              <div className="flex items-center gap-2">
                <TimeInput aria-label={`${name}, from`} value={shift.start} onChange={(e) => change(i, { start: e.target.value })} className="max-w-40 px-2" />
                <span className="text-sm text-muted-foreground">to</span>
                <TimeInput aria-label={`${name}, until`} value={shift.end} onChange={(e) => change(i, { end: e.target.value })} className="max-w-40 px-2" />
                {shifts.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${describeDay([shift])}`}
                    onClick={() => onChange(shifts.filter((_, j) => j !== i))}
                  >
                    <XIcon className="text-muted-foreground" />
                  </Button>
                )}
              </div>
              {shift.start && shift.end && endsNextDay(shift) && (
                <p className="text-sm text-muted-foreground">Runs past midnight, until {formatTime(shift.end)} the next day.</p>
              )}
            </Fragment>
          ))}
          <div className="flex flex-wrap gap-2">
            {withBreak && (
              <Button variant="outline" onClick={() => onChange(withBreak)}>
                <CoffeeIcon className="text-muted-foreground" />
                Add a break
              </Button>
            )}
            <Button variant="outline" onClick={onCopy}>
              <CopyIcon className="text-muted-foreground" />
              Copy to other days
            </Button>
          </div>
        </motion.div>
      )}
    </li>
  )
}
