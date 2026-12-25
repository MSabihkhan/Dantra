import { CalendarCheckIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { type Branch, type TimeOff, useBranches, useDeleteTimeOff, useTimeOff } from '@/api/clinic'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useReadOnly } from '@/hooks/use-read-only'
import { todayText } from '@/lib/datetime'
import { AddTimeOffSheet } from './add-time-off-sheet'
import { describeRange } from './day-off'
import { Section } from './parts'
import { VisitsToMove } from './visits-to-move'

function whoIsOff(off: TimeOff, branches: Branch[]): string {
  if (off.dentist) return off.dentist
  const branch = branches.length > 1 ? branches.find((b) => b.id === off.branch_id)?.name : undefined
  if (off.chair) return off.chair
  return branch ? `${branch} closed` : 'Clinic closed'
}

export function TimeOffSection() {
  const today = todayText()
  const list = useTimeOff(today)
  const branches = useBranches()
  const remove = useDeleteTimeOff()
  const readOnly = useReadOnly()
  const [open, setOpen] = useState<{ sheet: 'visits' | 'remove'; off: TimeOff } | 'add' | null>(null)
  const close = () => setOpen(null)
  const name = (off: TimeOff) => whoIsOff(off, branches.data ?? [])

  return (
    <Section
      title="Time off and holidays"
      actions={
        <Button disabled={readOnly} onClick={() => setOpen('add')}>
          <PlusIcon weight="bold" />
          Add
        </Button>
      }
    >
      <QueryView
        query={list}
        empty={<EmptyState icon={CalendarCheckIcon} title="Nothing planned" text="Add leave, a holiday or a broken chair, so nobody is booked then." />}
      >
        {(rows) => (
          <ul className="-mx-4 divide-y border-y bg-card md:mx-0 md:rounded-lg md:border">
            {rows.map((off) => (
              <li key={off.id} className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_auto] md:items-center">
                <div>
                  <p className="font-medium">{name(off)}</p>
                  <p className="text-sm">{describeRange(off)}</p>
                  <p className="text-sm text-muted-foreground">{off.reason}</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="max-md:flex-1" onClick={() => setOpen({ sheet: 'visits', off })}>
                    Visits to move
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={readOnly}
                    aria-label={`Remove ${name(off)}, ${describeRange(off)}`}
                    onClick={() => setOpen({ sheet: 'remove', off })}
                  >
                    <TrashIcon className="text-muted-foreground" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {open === 'add' && <AddTimeOffSheet onClose={close} />}
      {open && open !== 'add' && open.sheet === 'visits' && (
        <ResponsiveSheet open onOpenChange={(isOpen) => !isOpen && close()} desktop="side" title="Visits to move" description={`${name(open.off)}, ${describeRange(open.off)}`}>
          <VisitsToMove off={open.off} />
        </ResponsiveSheet>
      )}
      {open && open !== 'add' && (
        <ConfirmSheet
          open={open.sheet === 'remove'}
          onOpenChange={(isOpen) => !isOpen && close()}
          title="Remove this time off?"
          description={`${name(open.off)}, ${describeRange(open.off)}. These times can be booked again.`}
          confirmLabel="Remove"
          destructive
          onConfirm={async () => {
            await remove.mutateAsync(open.off.id)
            toast.success('Removed')
          }}
        />
      )}
    </Section>
  )
}
