import { useState } from 'react'
import { errorMessage } from '@/api/client'
import { clinicApi, useBranches, useDentists, useWorkingHours } from '@/api/clinic'
import { useApiMutation } from '@/api/hooks'
import { ChoiceChip } from '@/components/shared/choices'
import { TimeInput } from '@/components/shared/date-time'
import { DAY_NAMES, endsNextDay, toHours, type Week, weekProblem } from '@/features/settings/week'
import { todayText } from '@/lib/datetime'
import { StepFrame } from './parts'

/** One simple week for every dentist who has none. Breaks and different days are in Settings. */
export function HoursStep({ onNext, onBack }: { onNext: () => void; onBack?: () => void }) {
  const branch = useBranches().data![0]
  const dentists = useDentists().data!
  const hours = useWorkingHours().data!
  const without = dentists.filter((d) => !hours.some((h) => h.dentist_id === d.id))
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5])
  const [start, setStart] = useState('10:00')
  const [end, setEnd] = useState('20:00')
  const [problem, setProblem] = useState('')
  const save = useApiMutation(async (week: Week) => {
    for (const { id } of without) {
      await clinicApi.setWorkingHours({ dentist_id: id, branch_id: branch.id, valid_from: todayText(), hours: toHours(week) })
    }
  })

  if (without.length === 0) {
    return (
      <StepFrame title="Working hours" text="All your dentists have hours. Change them any time in Settings." onBack={onBack} onContinue={onNext}>
        {null}
      </StepFrame>
    )
  }

  function send() {
    const week: Week = DAY_NAMES.map((_, day) => (days.includes(day) ? [{ start, end }] : []))
    if (days.length === 0) return setProblem('Choose at least one day.')
    const wrong = weekProblem(week)
    if (wrong) return setProblem(wrong.message)
    setProblem('')
    save.mutate(week, { onSuccess: onNext, onError: (error) => setProblem(errorMessage(error)) })
  }

  return (
    <StepFrame
      title="Working hours"
      text={`For ${without.map((d) => d.full_name).join(', ')}. Patients can only be booked inside these times.`}
      busy={save.isPending}
      problem={problem}
      onBack={onBack}
      onContinue={send}
    >
      <div role="group" aria-label="Open days" className="grid gap-2">
        <p className="text-sm font-medium">Open days</p>
        <div className="grid grid-cols-4 gap-2 min-[480px]:grid-cols-7">
          {DAY_NAMES.map((name, day) => (
            <ChoiceChip
              key={name}
              selected={days.includes(day)}
              aria-label={name}
              className="px-0"
              onClick={() => setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day])}
            >
              {name.slice(0, 3)}
            </ChoiceChip>
          ))}
        </div>
      </div>
      <div role="group" aria-label="Time" className="grid gap-2">
        <p className="text-sm font-medium">Time</p>
        <div className="flex items-center gap-2">
          <TimeInput aria-label="From" value={start} onChange={(e) => setStart(e.target.value)} />
          <span className="text-sm text-muted-foreground">to</span>
          <TimeInput aria-label="Until" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        {start && end && endsNextDay({ start, end }) && <p className="text-sm text-muted-foreground">This runs past midnight, into the next day.</p>}
      </div>
      <p className="text-sm text-muted-foreground">Breaks, or different times on some days? Set those later in Settings, Working hours.</p>
    </StepFrame>
  )
}
