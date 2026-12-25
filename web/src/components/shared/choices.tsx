import { MinusIcon, PlusIcon } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import { type ComponentProps, useId } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** A big tappable option. Several in a row make a choice. */
export function ChoiceChip({ selected, className, ...props }: ComponentProps<'button'> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'min-h-11 rounded-lg border border-input bg-card px-3.5 text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground',
        className,
      )}
      {...props}
    />
  )
}

interface SegmentedProps<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  className?: string
}
/** Two to four short choices, one always on. */
export function Segmented<T extends string>({ label, value, onChange, options, className }: SegmentedProps<T>) {
  const pill = useId()
  return (
    <div role="group" aria-label={label} className={cn('inline-flex rounded-lg bg-muted p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="relative h-[calc(var(--control)-0.5rem)] flex-1 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none after:absolute after:-inset-y-1 after:inset-x-0 focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:text-foreground"
        >
          {option.value === value && (
            <motion.span
              layoutId={pill}
              transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              className="absolute inset-0 rounded-md bg-card shadow-raised"
            />
          )}
          <span className="relative">{option.label}</span>
        </button>
      ))}
    </div>
  )
}

interface StepperProps {
  label: string
  /** The value as text, e.g. "45 min". */
  text: string
  onLess?: () => void
  onMore?: () => void
}
/** Less and more buttons. Leave a handler out to turn that side off. */
export function Stepper({ label, text, onLess, onMore }: StepperProps) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon" disabled={!onLess} onClick={onLess} aria-label={`${label}: less`}>
        <MinusIcon />
      </Button>
      <output className="min-w-24 text-center text-sm font-medium tabular-nums">{text}</output>
      <Button type="button" variant="outline" size="icon" disabled={!onMore} onClick={onMore} aria-label={`${label}: more`}>
        <PlusIcon />
      </Button>
    </div>
  )
}
