import { PlusIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useMe } from '@/api/auth'
import { type Staff, useStaff } from '@/api/clinic'
import { DataList } from '@/components/shared/data-list'
import { QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatPhone } from '@/lib/phone'
import { Muted, Section } from './parts'
import { AddStaffSheet, EditStaffSheet, ROLE_NAMES } from './staff-sheets'

export function StaffSection() {
  const me = useMe()
  const staff = useStaff()
  const readOnly = useReadOnly()
  const [open, setOpen] = useState<'add' | number | null>(null)
  const editing = staff.data?.find((person) => person.id === open)
  const work = (person: Staff) =>
    `${ROLE_NAMES[person.role]}${person.takes_patients && person.role !== 'dentist' ? ', sees patients' : ''}`

  return (
    <Section
      title="Staff"
      actions={
        <Button disabled={readOnly} onClick={() => setOpen('add')}>
          <PlusIcon weight="bold" />
          Add staff
        </Button>
      }
    >
      <QueryView query={staff}>
        {(people) => (
          <DataList
            label="Staff"
            rows={[...people].sort((a, b) => Number(b.active) - Number(a.active))}
            rowKey={(person) => person.id}
            onOpen={(person) => setOpen(person.id)}
            columns={[
              { header: 'Name', cell: (p) => <Name person={p} isMe={p.id === me.staff_id} /> },
              { header: 'Work', cell: work },
              { header: 'Username', cell: (p) => p.username ?? <Muted>None</Muted> },
              { header: 'Phone', cell: (p) => (p.phone ? formatPhone(p.phone) : <Muted>None</Muted>), className: 'tabular-nums' },
            ]}
            phoneRow={(p) => (
              <>
                <Name person={p} isMe={p.id === me.staff_id} />
                <span className="block text-sm text-muted-foreground">
                  {work(p)}
                  {p.username && <span className="ml-3">{p.username}</span>}
                </span>
              </>
            )}
          />
        )}
      </QueryView>
      {open === 'add' && <AddStaffSheet onClose={() => setOpen(null)} />}
      {editing && <EditStaffSheet key={editing.id} person={editing} isMe={editing.id === me.staff_id} onClose={() => setOpen(null)} />}
    </Section>
  )
}

const Name = ({ person, isMe }: { person: Staff; isMe: boolean }) => (
  <span className="font-medium">
    {person.full_name}
    {isMe && <span className="font-normal text-muted-foreground"> (you)</span>}
    {!person.active && <span className="ml-2 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Switched off</span>}
  </span>
)
