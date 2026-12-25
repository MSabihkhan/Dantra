import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { ApiError, errorMessage } from '@/api/client'
import { type Branch, type Chair, useCreateBranch, useCreateChair, useUpdateBranch, useUpdateChair } from '@/api/clinic'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useReadOnly } from '@/hooks/use-read-only'
import { orNull } from '@/lib/forms'
import { SwitchRow } from './parts'

/** Mount it only while it is open. */
export function BranchSheet({ branch, onClose }: { branch: Branch | null; onClose: () => void }) {
  const readOnly = useReadOnly()
  const create = useCreateBranch()
  const update = useUpdateBranch()
  const busy = create.isPending || update.isPending
  const [name, setName] = useState(branch?.name ?? '')
  const [address, setAddress] = useState(branch?.address ?? '')
  const [phone, setPhone] = useState(branch?.phone ?? '')
  const [problem, setProblem] = useState<unknown>(null)
  const errors = problem instanceof ApiError ? problem.fields : {}

  async function save(event?: FormEvent) {
    event?.preventDefault()
    if (!name.trim()) return setProblem(new ApiError(0, 'invalid', 'Please check the form.', { name: 'Write the branch name.' }))
    setProblem(null)
    const body = { name: name.trim(), address: orNull(address), phone: orNull(phone) }
    try {
      await (branch ? update.mutateAsync({ id: branch.id, ...body }) : create.mutateAsync(body))
      toast.success(branch ? 'Saved' : `${body.name} added`)
      onClose()
    } catch (error) {
      setProblem(error)
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={branch ? 'Edit branch' : 'Add branch'}
      description="Patients see the address and phone on their page."
      footer={
        <Button disabled={busy || readOnly} onClick={() => void save()}>
          {busy ? 'Saving...' : branch ? 'Save changes' : 'Add branch'}
        </Button>
      }
    >
      <form noValidate className="grid gap-4" onSubmit={(e) => void save(e)}>
        <FormField label="Branch name" error={errors.name}>
          {(field) => <Input {...field} value={name} maxLength={120} placeholder="Johar Town" onChange={(e) => setName(e.target.value)} />}
        </FormField>
        <FormField label="Address" optional error={errors.address}>
          {(field) => <Input {...field} value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />}
        </FormField>
        <FormField label="Phone" optional error={errors.phone}>
          {(field) => <Input {...field} type="tel" value={phone} maxLength={60} placeholder="042 35761234" onChange={(e) => setPhone(e.target.value)} />}
        </FormField>
        <InlineError>{problem !== null && Object.keys(errors).length === 0 && errorMessage(problem)}</InlineError>
        <button type="submit" hidden />
      </form>
    </ResponsiveSheet>
  )
}

/** Mount it only while it is open. */
export function ChairSheet({ chair, branchId, onClose }: { chair: Chair | null; branchId: number; onClose: () => void }) {
  const readOnly = useReadOnly()
  const create = useCreateChair()
  const update = useUpdateChair()
  const busy = create.isPending || update.isPending
  const [name, setName] = useState(chair?.name ?? '')
  const [active, setActive] = useState(chair?.active ?? true)
  const [error, setError] = useState<string>()
  const [problem, setProblem] = useState('')

  async function save(event?: FormEvent) {
    event?.preventDefault()
    if (!name.trim()) return setError('Write a name, like Chair 1.')
    setError(undefined)
    setProblem('')
    try {
      await (chair
        ? update.mutateAsync({ id: chair.id, name: name.trim(), active })
        : create.mutateAsync({ branch_id: branchId, name: name.trim() }))
      toast.success(chair ? 'Saved' : `${name.trim()} added`)
      onClose()
    } catch (caught) {
      setProblem(errorMessage(caught))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={chair ? 'Edit chair' : 'Add chair'}
      footer={
        <Button disabled={busy || readOnly} onClick={() => void save()}>
          {busy ? 'Saving...' : chair ? 'Save changes' : 'Add chair'}
        </Button>
      }
    >
      <form noValidate className="grid gap-4" onSubmit={(e) => void save(e)}>
        <FormField label="Chair name" error={error}>
          {(field) => <Input {...field} value={name} maxLength={120} placeholder="Chair 1" onChange={(e) => setName(e.target.value)} />}
        </FormField>
        {chair && (
          <>
            <SwitchRow label="In use" hint="Switch off when it should not be booked any more" checked={active} onChange={setActive} />
            {chair.active && !active && (
              <p className="text-sm text-warning">
                Visits already booked on this chair stay there. If it is only broken for some days, use Time off instead: it lists the visits to move.
              </p>
            )}
          </>
        )}
        <InlineError>{problem}</InlineError>
        <button type="submit" hidden />
      </form>
    </ResponsiveSheet>
  )
}
