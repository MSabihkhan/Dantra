import { PlusIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useMe } from '@/api/auth'
import { useStaff } from '@/api/clinic'
import { Button } from '@/components/ui/button'
import { AddStaffSheet, ROLE_NAMES } from '@/features/settings/staff-sheets'
import { StepFrame } from './parts'

export function TeamStep({ onNext, onBack }: { onNext: () => void; onBack?: () => void }) {
  const me = useMe()
  const people = useStaff().data!.filter((p) => p.active)
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState('')

  return (
    <>
      <StepFrame
        title="Your team"
        text="Give each dentist and receptionist their own login. Working alone? Just continue."
        problem={problem}
        onBack={onBack}
        onContinue={() =>
          people.some((p) => p.takes_patients) ? onNext() : setProblem('Add at least one dentist, or go back and choose that you treat patients yourself.')
        }
      >
        <ul aria-label="Team" className="divide-y rounded-lg border bg-card text-sm">
          {people.map((p) => (
            <li key={p.id} className="flex min-h-13 items-center justify-between gap-3 px-4 py-2.5">
              <span className="min-w-0 font-medium wrap-anywhere">
                {p.full_name}
                {p.id === me.staff_id && <span className="font-normal text-muted-foreground"> (you)</span>}
              </span>
              <span className="shrink-0 text-muted-foreground">
                {ROLE_NAMES[p.role]}
                {p.role === 'owner' && p.takes_patients && ', dentist'}
              </span>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" onClick={() => setAdding(true)}>
          <PlusIcon weight="bold" />
          Add a person
        </Button>
      </StepFrame>
      {/* Outside the form above: it has a form of its own. */}
      {adding && (
        <AddStaffSheet
          onClose={() => {
            setAdding(false)
            setProblem('')
          }}
        />
      )}
    </>
  )
}
