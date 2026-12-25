import { CalendarXIcon, CaretDownIcon } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { errorMessage } from '@/api/client'
import type { PortalSlot } from '@/api/portal'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { type DateText, clockOf, dateOf, formatTime } from '@/lib/datetime'
import { groupBy } from '@/lib/group'
import { cn } from '@/lib/utils'
import { BIG, CallButton, ENTER, type Message, MessageBox, SlowHint } from './parts'
import { useSlotPages } from './use-portal'
import { howSoon, longDay } from './words'

export const DAYS_AT_ONCE = 5

interface TimesStepProps {
  visitId: number
  phone: string | null
  branch: string
  /** The day the patient opened last; stays when they come back from the next step. */
  openDay: DateText | null
  onOpenDay: (day: DateText) => void
  /** Bring that day into view. Not while a message above it has to be read. */
  showOpenDay: boolean
  /** How many days are on screen; stays too. */
  wanted: number
  onWanted: (days: number) => void
  onPick: (slot: PortalSlot) => void
}

/** Days with free times. One day is open at a time, so there is never a wall of buttons. */
export function TimesStep({ visitId, phone, branch, openDay, onOpenDay, showOpenDay, wanted, onWanted, onPick }: TimesStepProps) {
  const query = useSlotPages(visitId)
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = query
  const days = [...groupBy(query.data?.pages.flat() ?? [], (slot) => dateOf(slot.starts_at))]
  // Keep loading until there are enough days, for example when the dentist is away for two weeks.
  const needsMore = query.isSuccess && days.length < wanted && hasNextPage
  useEffect(() => {
    if (needsMore && !isFetchingNextPage) void fetchNextPage()
  }, [needsMore, isFetchingNextPage, fetchNextPage])

  const shown = days.slice(0, wanted)
  const loading = query.isPending || needsMore || isFetchingNextPage
  const open = shown.some(([day]) => day === openDay) ? openDay : shown[0]?.[0]

  return (
    <div className="grid gap-3">
      {shown.map(([day, slots]) => (
        <DayTimes key={day} day={day} slots={slots} open={day === open} chosen={showOpenDay && day === openDay} onOpen={() => onOpenDay(day)} onPick={onPick} />
      ))}
      {isError ? (
        <div className="grid gap-3">
          <MessageBox message={{ tone: 'bad', title: 'The free times did not load', text: errorMessage(query.error) } satisfies Message} />
          <Button size="lg" variant="outline" className={BIG} onClick={() => void (query.data ? fetchNextPage() : query.refetch())}>
            Try again
          </Button>
        </div>
      ) : loading ? (
        <div role="status" aria-label="Loading free times" className="grid gap-3">
          {Array.from({ length: shown.length ? 1 : 4 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
          <SlowHint busy />
        </div>
      ) : days.length === 0 ? (
        <div className="grid gap-4 rounded-2xl border bg-card p-5">
          <CalendarXIcon className="size-8 text-muted-foreground" aria-hidden />
          <div>
            <p className="text-lg font-semibold">No free times online</p>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              This dentist has no free time in the next 60 days. The clinic may still find a time for you. Please call.
            </p>
          </div>
          <CallButton phone={phone} name={branch} variant="default" />
        </div>
      ) : days.length > wanted || hasNextPage ? (
        <Button size="lg" variant="outline" className={BIG} onClick={() => onWanted(wanted + DAYS_AT_ONCE)}>
          Show more days
        </Button>
      ) : (
        <div className="grid gap-3 pt-2">
          <p className="leading-relaxed text-muted-foreground">
            There are no more days to choose online. If no time suits you, please call the clinic.
          </p>
          <CallButton phone={phone} name={branch} />
        </div>
      )}
    </div>
  )
}

const partOfDay = (slot: PortalSlot) => {
  const clock = clockOf(slot.starts_at)
  return clock < '12:00' ? 'Morning' : clock < '17:00' ? 'Afternoon' : 'Evening'
}

interface DayTimesProps {
  day: DateText
  slots: PortalSlot[]
  open: boolean
  /** The patient opened it, so keep it on screen. */
  chosen: boolean
  onOpen: () => void
  onPick: (slot: PortalSlot) => void
}
function DayTimes({ day, slots, open, chosen, onOpen, onPick }: DayTimesProps) {
  const ref = useRef<HTMLElement>(null)
  // Opening a day closes the one above it, which would push this one off the screen.
  useEffect(() => {
    if (open && chosen) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [open, chosen])
  return (
    <section ref={ref} className="scroll-my-4 rounded-xl border bg-card">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={onOpen}
          className="flex min-h-16 w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted"
        >
          <span className="flex-1">
            <span className="block text-lg leading-snug font-semibold">{longDay(day)}</span>
            <span className="block text-muted-foreground">
              {howSoon(day)}, {slots.length === 1 ? '1 free time' : `${slots.length} free times`}
            </span>
          </span>
          <CaretDownIcon className={cn('size-5 shrink-0 text-muted-foreground transition-transform duration-200', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      {open && (
        <div className={cn('grid gap-4 px-4 pt-1 pb-4', ENTER)}>
          {[...groupBy(slots, partOfDay)].map(([part, times]) => (
            <div key={part} role="group" aria-label={part}>
              <h3 className="mb-2 text-muted-foreground">{part}</h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
                {times.map((slot) => (
                  <Button key={slot.starts_at} size="lg" variant="outline" className="px-1 tabular-nums" onClick={() => onPick(slot)}>
                    {formatTime(slot.starts_at)}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
