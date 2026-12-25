import { ArmchairIcon, PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { type Branch, type Chair, useBranches, useChairs } from '@/api/clinic'
import { EmptyState, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useReadOnly } from '@/hooks/use-read-only'
import { BranchSheet, ChairSheet } from './places-sheets'
import { Section } from './parts'

type Open = { branch: Branch | null } | { chair: Chair | null; branchId: number } | null

export function PlacesSection() {
  const branches = useBranches()
  const chairs = useChairs()
  const readOnly = useReadOnly()
  const [open, setOpen] = useState<Open>(null)
  const close = () => setOpen(null)

  return (
    <Section
      title="Branches and chairs"
      actions={
        <Button variant="outline" disabled={readOnly} onClick={() => setOpen({ branch: null })}>
          <PlusIcon weight="bold" />
          Branch
        </Button>
      }
    >
      <QueryView
        query={branches}
        empty={<EmptyState title="No branch yet" text="Add your clinic's address first, then its chairs." />}
      >
        {(rows) => (
          <div className="grid gap-8">
            {rows.map((branch) => (
              <section key={branch.id} aria-label={branch.name}>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <h2 className="text-base font-medium">{branch.name}</h2>
                    <p className="text-muted-foreground">{branch.address ?? 'No address yet'}</p>
                    <p className="text-muted-foreground tabular-nums">{branch.phone ?? 'No phone yet'}</p>
                  </div>
                  <Button variant="outline" size="sm" aria-label={`Edit ${branch.name}`} onClick={() => setOpen({ branch })}>
                    <PencilSimpleIcon />
                    Edit
                  </Button>
                </div>
                <QueryView query={chairs}>
                  {(all) => (
                    <ul aria-label={`Chairs in ${branch.name}`} className="divide-y overflow-hidden rounded-lg border bg-card">
                      {all
                        .filter((chair) => chair.branch_id === branch.id)
                        .map((chair) => (
                          <li key={chair.id}>
                            <button
                              type="button"
                              onClick={() => setOpen({ chair, branchId: branch.id })}
                              className="flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted"
                            >
                              <ArmchairIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                              <span className="flex-1 font-medium">{chair.name}</span>
                              {!chair.active && <span className="text-muted-foreground">Not in use</span>}
                              <PencilSimpleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                            </button>
                          </li>
                        ))}
                      <li>
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => setOpen({ chair: null, branchId: branch.id })}
                          className="flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-primary transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted disabled:opacity-50"
                        >
                          <PlusIcon weight="bold" className="size-5" aria-hidden />
                          Add chair
                        </button>
                      </li>
                    </ul>
                  )}
                </QueryView>
              </section>
            ))}
          </div>
        )}
      </QueryView>
      {open && 'branch' in open && <BranchSheet branch={open.branch} onClose={close} />}
      {open && 'chair' in open && <ChairSheet chair={open.chair} branchId={open.branchId} onClose={close} />}
    </Section>
  )
}
