import { useState } from 'react'
import { ChoiceChip } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { Input } from '@/components/ui/input'
import { formatHours } from './hours-text'

interface HoursChoiceProps {
  label: string
  hint: string
  presets: number[]
  min: number
  value: number
  /** NaN while the typed number is not usable. */
  onChange: (hours: number) => void
  /** Words for a preset; formatHours otherwise. */
  name?: (hours: number) => string
}
/** Friendly presets, or any number of hours up to a week. */
export function HoursChoice({ label, hint, presets, min, value, onChange, name = formatHours }: HoursChoiceProps) {
  const [custom, setCustom] = useState(!presets.includes(value))
  const [text, setText] = useState(String(value))
  const wrong = custom && Number.isNaN(value)
  return (
    <section aria-label={label} className="grid gap-3">
      <div>
        <h3 className="text-sm font-medium">{label}</h3>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {presets.map((hours) => (
          <ChoiceChip
            key={hours}
            selected={!custom && value === hours}
            onClick={() => {
              setCustom(false)
              onChange(hours)
            }}
          >
            {name(hours)}
          </ChoiceChip>
        ))}
        <ChoiceChip
          selected={custom}
          onClick={() => {
            setCustom(true)
            setText(Number.isNaN(value) ? '' : String(value))
          }}
        >
          Other
        </ChoiceChip>
      </div>
      {custom && (
        <FormField label="Hours before the visit" error={wrong ? `Write a whole number from ${min} to 168 (one week).` : undefined}>
          {(field) => (
            <Input
              {...field}
              className="max-w-32"
              inputMode="numeric"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                const hours = /^\d+$/.test(e.target.value.trim()) ? Number(e.target.value) : NaN
                onChange(hours >= min && hours <= 168 ? hours : NaN)
              }}
            />
          )}
        </FormField>
      )}
    </section>
  )
}
