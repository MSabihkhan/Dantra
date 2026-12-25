import { useState } from 'react'
import { ChoiceChip } from '@/components/shared/choices'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { Button } from '@/components/ui/button'
import { DAY_NAMES } from './week'

/** Mount it only while it is open. */
export function CopyDaySheet({ day, onClose, onCopy }: { day: number; onClose: () => void; onCopy: (days: number[]) => void }) {
  const others = DAY_NAMES.map((_, i) => i).filter((i) => i !== day)
  const [days, setDays] = useState<number[]>([])
  const all = days.length === others.length
  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Copy ${DAY_NAMES[day]} to`}
      description="Those days get the same hours and breaks."
      footer={
        <Button
          disabled={days.length === 0}
          onClick={() => {
            onCopy(days)
            onClose()
          }}
        >
          {days.length === 0 ? 'Choose days' : `Copy to ${days.length} ${days.length === 1 ? 'day' : 'days'}`}
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2">
        <ChoiceChip selected={all} onClick={() => setDays(all ? [] : others)}>
          All days
        </ChoiceChip>
        {others.map((i) => (
          <ChoiceChip key={i} selected={days.includes(i)} onClick={() => setDays((old) => (old.includes(i) ? old.filter((d) => d !== i) : [...old, i]))}>
            {DAY_NAMES[i]}
          </ChoiceChip>
        ))}
      </div>
    </ResponsiveSheet>
  )
}
