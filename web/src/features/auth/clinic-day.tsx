import { useEffect, useState } from 'react'
import { useMedia } from '@/hooks/use-media'
import { cn } from '@/lib/utils'

/** Made-up visits, in the order they are booked. `at` is hours after 10:00. */
const visits = [
  { name: 'Usman Tariq', what: 'Root canal', chair: 0, at: 0, hours: 1.5 },
  { name: 'Faisal Butt', what: 'Checkup', chair: 1, at: 0.5, hours: 1 },
  { name: 'Imran Ali', what: 'Crown', chair: 2, at: 0, hours: 1.5 },
  { name: 'Bilal Ahmed', what: 'Braces', chair: 0, at: 2, hours: 1.5 },
  { name: 'Hira Aslam', what: 'Filling', chair: 1, at: 2, hours: 1 },
  { name: 'Ayesha Noor', what: 'Cleaning', chair: 2, at: 2, hours: 1 },
]
/** At this step the last visit is tried on Hira's chair. One step later it sits in its own. */
const CLASH = visits.length
const LAST = CLASH + 1

function noteFor(step: number) {
  if (step === 0) return 'A new day'
  if (step === CLASH) return 'Chair 2 is already booked at 12:00'
  if (step === LAST) return 'Moved to Chair 3, which is free'
  return `${visits[step - 1].name} is booked`
}

/** Decoration: a day that fills up by itself, where a double booking is refused. With reduced motion, the full day. */
export function ClinicDay() {
  const still = useMedia('(prefers-reduced-motion: reduce)')
  const [current, setStep] = useState(0)
  const step = still ? LAST : current

  useEffect(() => {
    if (still) return
    const wait = current === LAST ? 5000 : current === CLASH ? 2200 : 1100
    const timer = setTimeout(() => setStep(current === LAST ? 0 : current + 1), wait)
    return () => clearTimeout(timer)
  }, [still, current])

  return (
    <div aria-hidden className="mt-8 rounded-2xl bg-card text-[0.8125rem] leading-snug text-card-foreground select-none [--row:clamp(2.75rem,8.5vh,5rem)]">
      <div className="grid grid-cols-[3.5rem_repeat(3,1fr)] border-b font-medium">
        <span />
        {[1, 2, 3].map((n) => (
          <span key={n} className="px-2.5 py-2.5">Chair {n}</span>
        ))}
      </div>
      <div className="grid grid-cols-[3.5rem_1fr]">
        <div className="text-right text-xs text-muted-foreground tabular-nums">
          {['10:00', '11:00', '12:00', '1:00'].map((hour) => (
            <div key={hour} className="h-(--row) pt-1.5 pr-2.5">{hour}</div>
          ))}
        </div>
        <div className="relative overflow-hidden">
          <div className="grid grid-cols-3">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className={cn('h-(--row) border-l', i > 2 && 'border-t')} />
            ))}
          </div>
          {visits.map(({ name, what, chair, at, hours }, i) => {
            const shown = step > i
            const clash = i === visits.length - 1 && step <= CLASH
            const nudge = clash ? '0.75rem' : '0rem'
            return (
              <div
                key={name}
                className={cn('absolute top-0 left-0 w-1/3 p-1 ease-out-soft', shown ? 'transition-[transform,opacity] duration-700' : 'opacity-0')}
                style={{
                  height: `calc(var(--row) * ${hours})`,
                  transform: `translate(calc(${clash ? 100 : chair * 100}% + ${nudge}), calc(var(--row) * ${at} + ${nudge}))`,
                }}
              >
                <div className={cn('h-full overflow-hidden rounded-lg px-2 py-1.5', clash ? 'bg-destructive text-white dark:text-background' : 'bg-accent text-accent-foreground')}>
                  <p className="truncate font-semibold">{name}</p>
                  <p className="truncate">{what}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="border-t p-2.5">
        <p
          className={cn(
            'w-fit rounded-md px-2.5 py-1 font-medium',
            step === CLASH ? 'bg-destructive/10 text-destructive' : step === LAST ? 'bg-highlight text-highlight-foreground' : 'text-muted-foreground',
          )}
        >
          {noteFor(step)}
        </p>
      </div>
    </div>
  )
}
