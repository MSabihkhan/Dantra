import { FirstAidKitIcon } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

/**
 * Must appear wherever a patient is shown. `line` is for list rows, `box` for
 * one patient's own screen or sheet. Renders nothing when there are no alerts.
 */
export function MedicalAlert({
  text,
  variant = 'line',
  className,
}: {
  text?: string | null
  variant?: 'line' | 'box'
  className?: string
}) {
  if (!text) return null
  return (
    <p
      className={cn(
        'flex items-start gap-1.5 font-medium text-destructive',
        variant === 'line' ? 'text-xs' : 'rounded-lg bg-destructive/9 px-3 py-2.5 text-sm',
        className,
      )}
    >
      <FirstAidKitIcon weight="fill" className="mt-px size-4 shrink-0" aria-hidden />
      <span>
        <span className="sr-only">Medical alert: </span>
        {text}
      </span>
    </p>
  )
}
