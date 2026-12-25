import { useState } from 'react'
import { errorMessage } from '@/api/client'
import { useApiMutation } from '@/api/hooks'
import { jobsApi, useProcedures } from '@/api/jobs'
import { Input } from '@/components/ui/input'
import { formatMinutes } from '@/lib/datetime'
import { formatMoney } from '@/lib/money'
import { StepFrame } from './parts'
import { readPrices, TREATMENTS } from './setup'

export function PricesStep({ onNext, onBack }: { onNext: () => void; onBack?: () => void }) {
  const existing = useProcedures(true).data!
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [wrong, setWrong] = useState<string[]>([])
  const [problem, setProblem] = useState('')
  const save = useApiMutation(async () => {
    // Read again, so trying once more after a lost connection goes on where it stopped.
    for (const item of readPrices(prices, await jobsApi.procedures(true)).add) await jobsApi.createProcedure(item)
  })

  function send() {
    const read = readPrices(prices, existing)
    setWrong(read.wrong)
    if (read.wrong.length > 0) return setProblem('Write prices as whole rupees, like 5000.')
    if (read.add.length === 0 && existing.length === 0) return setProblem('Write at least one price, or skip this for now.')
    setProblem('')
    save.mutate(undefined, { onSuccess: onNext, onError: (error) => setProblem(errorMessage(error)) })
  }

  return (
    <StepFrame
      title="Your prices"
      text="Write a price for each treatment you offer. Leave the others empty. You can add more in Settings."
      busy={save.isPending}
      problem={problem}
      onBack={onBack}
      onContinue={send}
      onSkip={existing.length === 0 ? onNext : undefined}
    >
      <ul className="divide-y rounded-lg border bg-card text-sm">
        {TREATMENTS.map(({ name, default_sessions, default_minutes }) => {
          const saved = existing.find((p) => p.name.toLowerCase() === name.toLowerCase())
          return (
            <li key={name} className="grid min-h-15 grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-3 px-4 py-2">
              <label htmlFor={`price-${name}`} className="min-w-0">
                <span className="block font-medium">{name}</span>
                <span className="block text-muted-foreground">
                  {default_sessions > 1 && `${default_sessions} visits, `}
                  {formatMinutes(default_minutes)}
                  {default_sessions > 1 && ' each'}
                </span>
              </label>
              {saved ? (
                <span id={`price-${name}`} className="text-right font-medium tabular-nums">
                  {formatMoney(saved.default_price)}
                </span>
              ) : (
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">Rs</span>
                  <Input
                    id={`price-${name}`}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={12}
                    aria-invalid={wrong.includes(name)}
                    value={prices[name] ?? ''}
                    onChange={(e) => {
                      setPrices({ ...prices, [name]: e.target.value })
                      setWrong(wrong.filter((other) => other !== name))
                      setProblem('')
                    }}
                    className="pl-9 text-right tabular-nums"
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </StepFrame>
  )
}
