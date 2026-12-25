import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { ApiError, errorMessage } from '@/api/client'
import { type Procedure, useCreateProcedure, useUpdateProcedure } from '@/api/jobs'
import { Stepper } from '@/components/shared/choices'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useReadOnly } from '@/hooks/use-read-only'
import { parseMoney } from '@/lib/money'
import { SwitchRow } from './parts'

const FOLLOW_UPS = new Map([
  [0, 'No call'],
  [1, 'The next day'],
  [3, 'After 3 days'],
  [7, 'After 1 week'],
  [14, 'After 2 weeks'],
  [30, 'After 1 month'],
  [90, 'After 3 months'],
  [180, 'After 6 months'],
  [365, 'After 1 year'],
])
const wholeNumber = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : null)

/** Mount it only while it is open. */
export function ProcedureSheet({ procedure, onClose }: { procedure: Procedure | null; onClose: () => void }) {
  const readOnly = useReadOnly()
  const create = useCreateProcedure()
  const update = useUpdateProcedure()
  const busy = create.isPending || update.isPending
  const [name, setName] = useState(procedure?.name ?? '')
  const [price, setPrice] = useState(procedure ? String(procedure.default_price) : '')
  const [minutes, setMinutes] = useState(String(procedure?.default_minutes ?? 30))
  const [sessions, setSessions] = useState(procedure?.default_sessions ?? 1)
  const [followUp, setFollowUp] = useState(procedure?.follow_up_days ?? 0)
  const [active, setActive] = useState(procedure?.active ?? true)
  const [problem, setProblem] = useState<unknown>(null)
  const errors = problem instanceof ApiError ? problem.fields : {}

  async function save(event?: FormEvent) {
    event?.preventDefault()
    const default_price = parseMoney(price)
    const default_minutes = wholeNumber(minutes)
    const wrong: Record<string, string> = {}
    if (!name.trim()) wrong.name = 'Write the name.'
    if (default_price === null) wrong.default_price = 'Write a whole number, like 5000.'
    if (default_minutes === null || default_minutes < 5 || default_minutes > 720) wrong.default_minutes = 'Write 5 to 720 minutes.'
    if (Object.keys(wrong).length > 0) return setProblem(new ApiError(0, 'invalid', 'Please check the form.', wrong))

    setProblem(null)
    const body = {
      name: name.trim(),
      default_price: default_price!,
      default_minutes: default_minutes!,
      default_sessions: sessions,
      follow_up_days: followUp || null,
      active,
    }
    try {
      await (procedure ? update.mutateAsync({ id: procedure.id, ...body }) : create.mutateAsync(body))
      toast.success(procedure ? 'Saved' : `${body.name} added`)
      onClose()
    } catch (error) {
      setProblem(error)
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={procedure ? 'Edit treatment' : 'Add treatment'}
      footer={
        <Button disabled={busy || readOnly} onClick={() => void save()}>
          {busy ? 'Saving...' : procedure ? 'Save changes' : 'Add to the price list'}
        </Button>
      }
    >
      <form noValidate className="grid gap-5" onSubmit={(e) => void save(e)}>
        <FormField label="Name" error={errors.name}>
          {(field) => <Input {...field} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Price in Rs" error={errors.default_price}>
            {(field) => <Input {...field} inputMode="numeric" value={price} placeholder="5000" onChange={(e) => setPrice(e.target.value)} />}
          </FormField>
          <FormField label="Minutes per visit" error={errors.default_minutes}>
            {(field) => <Input {...field} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />}
          </FormField>
        </div>
        {procedure && <p className="-mt-2 text-sm text-muted-foreground">Treatments already given to patients keep their old price.</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium">Visits needed</span>
          <Stepper
            label="Visits needed"
            text={String(sessions)}
            onLess={sessions > 1 ? () => setSessions(sessions - 1) : undefined}
            onMore={sessions < 100 ? () => setSessions(sessions + 1) : undefined}
          />
        </div>
        <FormField label="Follow-up call" hint="The patient joins the call list by themselves after the treatment is finished." error={errors.follow_up_days}>
          {(field) => (
            <NativeSelect {...field} value={followUp} onChange={(e) => setFollowUp(Number(e.target.value))}>
              {!FOLLOW_UPS.has(followUp) && <option value={followUp}>After {followUp} days</option>}
              {[...FOLLOW_UPS].map(([days, label]) => (
                <option key={days} value={days}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        {procedure && <SwitchRow label="Offered" hint="Switch off to hide it when adding treatments" checked={active} onChange={setActive} />}
        <InlineError>{problem !== null && Object.keys(errors).length === 0 && errorMessage(problem)}</InlineError>
        <button type="submit" hidden />
      </form>
    </ResponsiveSheet>
  )
}
