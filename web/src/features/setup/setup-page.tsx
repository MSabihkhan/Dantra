import { CheckCircleIcon } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '@/api/auth'
import { PageSkeleton } from '@/app/page-skeleton'
import { ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { formatDay } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { ClinicStep } from './clinic-step'
import { HoursStep } from './hours-step'
import { StepTitle } from './parts'
import { PricesStep } from './prices-step'
import { STEPS, type Step, useSetup } from './setup'
import { TeamStep } from './team-step'

/** A new clinic's first minutes. Every step saves, so it can be left and opened again. */
export default function SetupPage() {
  const setup = useSetup()
  const [chosen, setChosen] = useState<Step | null>(null)
  // The step we opened on stays until the owner presses Continue, although saving changes what is missing.
  if (chosen === null && setup.step) setChosen(setup.step)

  if (setup.error) return <ErrorState error={setup.error} onRetry={setup.retry} className="min-h-dvh justify-center" />
  if (!chosen) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <PageSkeleton />
      </div>
    )
  }
  const index = STEPS.indexOf(chosen as (typeof STEPS)[number])
  const next = () => setChosen(STEPS[index + 1] ?? 'done')
  const back = index > 0 ? () => setChosen(STEPS[index - 1]) : undefined

  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-start px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] md:pt-10">
      {chosen !== 'done' && (
        <div className="mb-6">
          <div className="flex min-h-11 items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">
              Step {index + 1} of {STEPS.length}
            </p>
            <Button asChild variant="ghost" className="-mr-4">
              <Link to="/">Do this later</Link>
            </Button>
          </div>
          <div className="mt-1 grid grid-cols-4 gap-1.5" aria-hidden>
            {STEPS.map((step, i) => (
              <span key={step} className={cn('h-1.5 rounded-full transition-colors duration-300', i <= index ? 'bg-primary' : 'bg-muted')} />
            ))}
          </div>
        </div>
      )}
      <motion.div key={chosen} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
        {chosen === 'clinic' && <ClinicStep onNext={next} />}
        {chosen === 'team' && <TeamStep onNext={next} onBack={back} />}
        {chosen === 'hours' && <HoursStep onNext={next} onBack={back} />}
        {chosen === 'prices' && <PricesStep onNext={next} onBack={back} />}
        {chosen === 'done' && <Done />}
      </motion.div>
    </main>
  )
}

function Done() {
  const { clinic, subscription } = useMe()
  return (
    <div className="grid justify-items-center pt-[14dvh] text-center">
      <CheckCircleIcon weight="fill" className="size-12 text-primary" aria-hidden />
      <StepTitle className="mt-4">{clinic.name} is ready</StepTitle>
      <p className="mt-1 max-w-[38ch] text-sm text-muted-foreground">
        You can change everything later in Settings.
        {subscription.tier === 'trial' && subscription.paid_until && ` Your free trial runs until ${formatDay(subscription.paid_until)}.`}
      </p>
      <div className="mt-6 grid w-full max-w-xs gap-2">
        <Button asChild size="lg">
          <Link to="/new">Book the first visit</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link to="/">Open the calendar</Link>
        </Button>
      </div>
    </div>
  )
}
