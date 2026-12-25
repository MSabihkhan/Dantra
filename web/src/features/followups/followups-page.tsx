import { CaretRightIcon, CheckCircleIcon, PlusIcon, ReceiptIcon } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { type Followup, type FollowupReason, FOLLOWUP_REASONS, useDueFollowups, useQueueDues } from '@/api/followups'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatDay, todayText } from '@/lib/datetime'
import { can } from '@/lib/permissions'
import { formatPhone } from '@/lib/phone'
import { cn } from '@/lib/utils'
import { AddFollowupSheet } from './add-followup-sheet'
import { FollowupSheet } from './followup-sheet'

const GROUPS: { reason: FollowupReason; title: string }[] = [
  { reason: 'follow_up', title: 'After treatment' },
  { reason: 'recall', title: 'Time for a checkup' },
  { reason: 'dues', title: 'Unpaid bills' },
]

/** Who to call today, and everyone still waiting from earlier days. */
export default function FollowupsPage() {
  const me = useMe()
  const readOnly = useReadOnly()
  const due = useDueFollowups()
  const queueDues = useQueueDues()
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Followup | null>(null)
  const count = due.data?.length

  const findUnpaid = () =>
    queueDues.mutate(undefined, {
      onSuccess: ({ created }) =>
        toast.success(
          created === 0 ? 'No new unpaid bills to add' : `${created} unpaid ${created === 1 ? 'bill' : 'bills'} added to the list`,
        ),
      onError: (error) => toast.error(errorMessage(error)),
    })

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Follow-ups"
        subtitle={count === undefined ? 'Patients to call' : count === 0 ? 'Nobody left to call' : `${count} to call`}
        actions={
          <Button disabled={readOnly} onClick={() => setAdding(true)}>
            <PlusIcon weight="bold" />
            Add
          </Button>
        }
      />
      {can(me.role, 'money.use') && (
        <Button variant="outline" className="mb-5 max-md:w-full" disabled={readOnly || queueDues.isPending} onClick={findUnpaid}>
          <ReceiptIcon className="text-muted-foreground" />
          {queueDues.isPending ? 'Looking...' : 'Add patients with unpaid bills'}
        </Button>
      )}
      <QueryView
        query={due}
        empty={
          <EmptyState
            icon={CheckCircleIcon}
            title="No calls for today"
            text="Patients appear here by themselves when a treatment needs a follow-up."
          />
        }
      >
        {(rows) => (
          <div className="grid gap-6">
            {GROUPS.map(({ reason, title }) => (
              <Group key={reason} title={title} rows={rows.filter((row) => row.reason === reason)} onOpen={setOpen} />
            ))}
          </div>
        )}
      </QueryView>
      {adding && <AddFollowupSheet onClose={() => setAdding(false)} />}
      {open && <FollowupSheet key={open.id} followup={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Group({ title, rows, onOpen }: { title: string; rows: Followup[]; onOpen: (row: Followup) => void }) {
  if (rows.length === 0) return null
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">
        {title} <span className="tabular-nums">({rows.length})</span>
      </h2>
      <ul className="-mx-4 divide-y overflow-hidden border-y bg-card md:mx-0 md:rounded-lg md:border">
        <AnimatePresence initial={false}>
          {rows.map((row) => (
            <motion.li key={row.id} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.18 }}>
              <button
                type="button"
                onClick={() => onOpen(row)}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{row.full_name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {row.procedure ?? FOLLOWUP_REASONS[row.reason]}
                    <span className="ml-3 whitespace-nowrap tabular-nums">{formatPhone(row.phone)}</span>
                  </span>
                </span>
                <DueLabel dueOn={row.due_on} />
                <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}

function DueLabel({ dueOn }: { dueOn: string }) {
  const late = dueOn < todayText()
  return (
    <span className={cn('shrink-0 text-right text-sm', late ? 'text-warning' : 'text-muted-foreground')}>
      {late ? `Since ${formatDay(dueOn)}` : 'Today'}
    </span>
  )
}
