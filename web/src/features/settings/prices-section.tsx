import { PlusIcon, TagIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { type Procedure, useProcedures } from '@/api/jobs'
import { DataList } from '@/components/shared/data-list'
import { Money } from '@/components/shared/money'
import { EmptyState, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatMinutes } from '@/lib/datetime'
import { Section } from './parts'
import { ProcedureSheet } from './procedure-sheet'

const visits = (count: number) => `${count} ${count === 1 ? 'visit' : 'visits'}`

export function PricesSection() {
  const procedures = useProcedures(true)
  const readOnly = useReadOnly()
  const [open, setOpen] = useState<Procedure | 'add' | null>(null)

  return (
    <Section
      title="Price list"
      actions={
        <Button disabled={readOnly} onClick={() => setOpen('add')}>
          <PlusIcon weight="bold" />
          Add
        </Button>
      }
    >
      <QueryView query={procedures} empty={<EmptyState icon={TagIcon} title="No treatments yet" text="Add the treatments you offer, with their prices." />}>
        {(rows) => (
          <DataList
            label="Price list"
            rows={[...rows].sort((a, b) => Number(b.active) - Number(a.active))}
            rowKey={(p) => p.id}
            onOpen={setOpen}
            columns={[
              { header: 'Treatment', cell: (p) => <Name procedure={p} /> },
              { header: 'Length', cell: (p) => `${visits(p.default_sessions)}, ${formatMinutes(p.default_minutes)}${p.default_sessions > 1 ? ' each' : ''}` },
              { header: 'Price', align: 'right', cell: (p) => <Money amount={p.default_price} /> },
            ]}
            phoneRow={(p) => (
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <Name procedure={p} />
                  <span className="block text-sm text-muted-foreground">
                    {visits(p.default_sessions)}, {formatMinutes(p.default_minutes)}
                    {p.default_sessions > 1 && ' each'}
                  </span>
                </span>
                <Money amount={p.default_price} className="font-medium" />
              </span>
            )}
          />
        )}
      </QueryView>
      {open && <ProcedureSheet procedure={open === 'add' ? null : open} onClose={() => setOpen(null)} />}
    </Section>
  )
}

const Name = ({ procedure }: { procedure: Procedure }) => (
  <span className="font-medium">
    {procedure.name}
    {!procedure.active && <span className="ml-2 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Not offered</span>}
  </span>
)
