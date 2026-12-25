import { CalendarBlankIcon, CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react'
import { type ComponentProps, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { addDays, type DateText, formatDay, formatDayNear, todayText } from '@/lib/datetime'
import { cn } from '@/lib/utils'

// The calendar needs Date objects. They hold only a year, month and day here, never a time.
const toDate = (day: DateText) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
const toText = (d: Date): DateText =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

interface DatePickerProps {
  value: DateText | null
  onChange: (day: DateText) => void
  min?: DateText
  max?: DateText
  /** Month and year menus, for a date of birth. */
  farDates?: boolean
  /** "Today" and "Tomorrow" instead of the date. */
  nearNames?: boolean
  id?: string
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

export function DatePicker({ value, onChange, min, max, farDates, nearNames, className, ...field }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const today = todayText()
  const text = !value ? 'Choose a date' : nearNames ? formatDayNear(value) : formatDay(value)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className={cn('justify-start px-3 font-medium', className)} {...field}>
          <CalendarBlankIcon className="text-muted-foreground" />
          <span className={cn(!value && 'font-normal text-muted-foreground')}>{text}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-1">
        <Calendar
          mode="single"
          weekStartsOn={1}
          today={toDate(today)}
          selected={value ? toDate(value) : undefined}
          defaultMonth={toDate(value ?? (farDates ? '1990-01-01' : today))}
          captionLayout={farDates ? 'dropdown' : 'label'}
          startMonth={toDate(min ?? (farDates ? '1920-01-01' : '2020-01-01'))}
          endMonth={toDate(max ?? addDays(today, 730))}
          disabled={[...(min ? [{ before: toDate(min) }] : []), ...(max ? [{ after: toDate(max) }] : [])]}
          onSelect={(d) => {
            if (d) onChange(toText(d))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** Previous day, the day itself (opens the calendar), next day. */
export function DaySwitcher({ value, onChange }: { value: DateText; onChange: (day: DateText) => void }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" onClick={() => onChange(addDays(value, -1))} aria-label="Day before">
        <CaretLeftIcon />
      </Button>
      <DatePicker value={value} onChange={onChange} nearNames className="min-w-32 flex-1 justify-center" />
      <Button variant="outline" size="icon" onClick={() => onChange(addDays(value, 1))} aria-label="Next day">
        <CaretRightIcon />
      </Button>
    </div>
  )
}

/** "HH:MM" in and out. The phone shows its own clock picker. */
export function TimeInput(props: Omit<ComponentProps<'input'>, 'type'>) {
  return <Input type="time" step={300} {...props} className={cn('tabular-nums', props.className)} />
}
