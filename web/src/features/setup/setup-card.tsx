import { ListChecksIcon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { type Step, useSetup } from './setup'

const TEXT: Record<Exclude<Step, 'done'>, string> = {
  clinic: 'Add your chairs to start booking.',
  team: 'Add a dentist to start booking.',
  hours: 'Add working hours to start booking.',
  prices: 'Add your prices to start giving treatments.',
}

/** For the owner, until the clinic has what it needs. */
export function SetupCard() {
  const { step } = useSetup()
  if (!step || step === 'done') return null
  return (
    <section aria-label="Setup" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border bg-card p-4">
      <ListChecksIcon className="size-6 shrink-0 text-primary" aria-hidden />
      <div className="min-w-40 flex-1">
        <p className="font-medium">Finish setting up your clinic</p>
        <p className="text-sm text-muted-foreground">{TEXT[step]}</p>
      </div>
      <Button asChild className="max-[430px]:w-full">
        <Link to="/setup">Continue setup</Link>
      </Button>
    </section>
  )
}
