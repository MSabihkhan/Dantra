import { CheckCircleIcon, type Icon, PhoneIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatPhone } from '@/lib/phone'
import { cn } from '@/lib/utils'

/** Big buttons whose words may wrap on a small phone or with large text. */
export const BIG = 'h-auto min-h-13 w-full py-2.5 whitespace-normal'

/** Short entrance. CSS only, so the patient's phone does not download the motion library. */
export const ENTER = 'animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-out-soft'

interface CallButtonProps {
  phone: string | null | undefined
  /** Who answers, for example the branch. */
  name: string
  variant?: 'default' | 'outline'
}
export function CallButton({ phone, name, variant = 'outline' }: CallButtonProps) {
  if (!phone) return null
  return (
    <Button asChild size="lg" variant={variant} className={BIG}>
      <a href={`tel:${phone}`} aria-label={`Call ${name}, ${formatPhone(phone)}`}>
        <PhoneIcon weight="fill" aria-hidden />
        <span>
          Call <span className="whitespace-nowrap tabular-nums">{formatPhone(phone)}</span>
        </span>
      </a>
    </Button>
  )
}

export interface Message {
  tone: 'good' | 'bad'
  title: string
  text?: string
}
/** The result of what the patient just did. It takes the focus, so it is seen and read aloud. */
export function MessageBox({ message, className }: { message: Message; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [message])
  const good = message.tone === 'good'
  const IconPart = good ? CheckCircleIcon : WarningCircleIcon
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={good ? 'status' : 'alert'}
      className={cn(
        'flex gap-3 rounded-xl p-4 outline-none',
        good ? 'bg-highlight text-highlight-foreground' : 'bg-destructive/10 text-destructive',
        ENTER,
        className,
      )}
    >
      <IconPart className="mt-0.5 size-6 shrink-0" weight="fill" aria-hidden />
      <div>
        <p className="text-lg leading-snug font-semibold">{message.title}</p>
        {message.text && <p className={cn('mt-1', !good && 'text-foreground')}>{message.text}</p>}
      </div>
    </div>
  )
}

/** A whole screen with one thing to say. */
export function Notice({ icon: IconPart, title, text, children }: { icon: Icon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className={cn('mx-auto flex max-w-md flex-col items-start gap-3 pt-[12dvh]', ENTER)}>
      <IconPart className="size-10 text-primary" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="leading-relaxed text-muted-foreground">{text}</p>
      {children && <div className="mt-3 grid w-full gap-3">{children}</div>}
    </div>
  )
}

/** True when something has been going on for longer than people expect. */
function useSlow(busy: boolean): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setSlow(true), 6000)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [busy])
  return slow
}
export function SlowHint({ busy }: { busy: boolean }) {
  const slow = useSlow(busy)
  return (
    <p role="status" className="text-muted-foreground empty:hidden">
      {slow && 'Your internet is slow. Please wait, this page is still working.'}
    </p>
  )
}
