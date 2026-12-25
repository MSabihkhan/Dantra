import { type ReactNode, useEffect, useRef } from 'react'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Takes the focus, so a screen reader says where we are after each Continue. */
export function StepTitle({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <h1 ref={ref} tabIndex={-1} className={cn('text-xl font-semibold tracking-tight outline-none', className)}>
      {children}
    </h1>
  )
}

interface StepFrameProps {
  title: string
  text: string
  busy?: boolean
  problem?: string
  onBack?: () => void
  onContinue: () => void
  /** Shown beside Continue when the step may be left empty. */
  onSkip?: () => void
  children: ReactNode
}
export function StepFrame({ title, text, busy, problem, onBack, onContinue, onSkip, children }: StepFrameProps) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onContinue()
      }}
    >
      <StepTitle>{title}</StepTitle>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      <div className="mt-6 grid gap-5">
        {children}
        <InlineError>{problem}</InlineError>
      </div>
      <div className="mt-8 flex gap-2">
        {onBack && (
          <Button type="button" variant="outline" size="lg" disabled={busy} onClick={onBack}>
            Back
          </Button>
        )}
        <Button type="submit" size="lg" className="flex-1" disabled={busy}>
          {busy ? 'Saving...' : 'Continue'}
        </Button>
      </div>
      {onSkip && (
        <Button type="button" variant="ghost" className="mt-2 w-full" disabled={busy} onClick={onSkip}>
          Skip for now
        </Button>
      )}
    </form>
  )
}
