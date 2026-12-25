import { dateOf, formatDayNear, formatTime } from '@/lib/datetime'
import { groupBy } from '@/lib/group'
import { ChoiceChip } from './choices'

interface SlotChipsProps<S extends { starts_at: string }> {
  slots: S[]
  /** The chosen start time. */
  value?: string
  onPick: (slot: S) => void
}

/** Free times as big buttons, grouped by day. Only draws: whoever uses it loads the slots. */
export function SlotChips<S extends { starts_at: string }>({ slots, value, onPick }: SlotChipsProps<S>) {
  const days = groupBy(slots, (slot) => dateOf(slot.starts_at))
  return (
    <div className="grid gap-5">
      {[...days].map(([day, daySlots]) => (
        <section key={day} aria-label={formatDayNear(day)}>
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">{formatDayNear(day)}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
            {daySlots.map((slot) => (
              <ChoiceChip
                key={slot.starts_at}
                selected={slot.starts_at === value}
                onClick={() => onPick(slot)}
                className="px-1 tabular-nums"
              >
                {formatTime(slot.starts_at)}
              </ChoiceChip>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
