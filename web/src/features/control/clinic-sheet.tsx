import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { type ClinicRow, controlApi, type NewOwnerPassword, type Plan, useControlMutation } from '@/api/control'
import { ChoiceChip } from '@/components/shared/choices'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { DatePicker } from '@/components/shared/date-time'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { Phone } from '@/components/shared/phone'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { SignInDetails } from '@/features/settings/password-fields'
import { addDays, formatDay, formatDayTime, todayText } from '@/lib/datetime'
import { PlanBadge } from './plan-badge'
import { addMonths, pausedPlan, startOfNext } from './plan'

const TIERS = ['trial', 'pilot', 'basic']
const GRACE = [0, 3, 7, 14, 30]

/** Mount it only while it is open. */
export function ClinicSheet({ clinic, onClose }: { clinic: ClinicRow; onClose: () => void }) {
  const today = todayText()
  const saved: Plan = { tier: clinic.tier, paid_until: clinic.paid_until ?? null, grace_days: clinic.grace_days }
  const save = useControlMutation(controlApi.setPlan)
  const reset = useControlMutation(controlApi.resetOwner)
  const [plan, setPlan] = useState(saved)
  const [problem, setProblem] = useState('')
  const [asking, setAsking] = useState<'pause' | 'reset' | null>(null)
  const [password, setPassword] = useState<NewOwnerPassword | null>(null)
  const set = (part: Partial<Plan>) => setPlan({ ...plan, ...part })
  const changed = JSON.stringify(plan) !== JSON.stringify(saved)
  // Always counted from the saved end, so a second tap does not add twice.
  const from = startOfNext(saved.paid_until, today)
  const ends = [
    { label: '+14 days', day: addDays(from, 14) },
    { label: '+1 month', day: addMonths(from, 1) },
    { label: '+1 year', day: addMonths(from, 12) },
    { label: 'No end date', day: null },
  ]

  async function send() {
    setProblem('')
    try {
      await save.mutateAsync({ id: clinic.id, ...plan })
      toast.success(`${clinic.name}: plan saved`)
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  if (password) {
    return (
      <ResponsiveSheet open onOpenChange={(open) => !open && onClose()} title="New temporary password" footer={<Button onClick={onClose}>I have saved it</Button>}>
        <SignInDetails name={clinic.owner ?? 'The owner'} username={password.username} password={password.temporary_password} />
      </ResponsiveSheet>
    )
  }

  return (
    <>
      <ResponsiveSheet
        open
        desktop="side"
        onOpenChange={(open) => !open && onClose()}
        title={<span className="wrap-anywhere">{clinic.name}</span>}
        footer={
          <Button disabled={!changed || save.isPending} onClick={() => void send()}>
            {save.isPending ? 'Saving...' : 'Save plan'}
          </Button>
        }
      >
        <div className="grid gap-6">
          <PlanBadge clinic={clinic} />
          <dl className="grid gap-2 text-sm">
            <Row label="Owner">{clinic.owner ?? 'No active owner'}</Row>
            <Row label="Username">{clinic.username ?? '-'}</Row>
            {clinic.email && (
              <Row label="Email">
                <a href={`mailto:${clinic.email}`} className="text-primary underline-offset-4 hover:underline">{clinic.email}</a>
              </Row>
            )}
            <Row label="Joined">{formatDay(clinic.created_at)}</Row>
            <Row label="Last sign-in">{clinic.last_login ? formatDayTime(clinic.last_login) : 'Never'}</Row>
          </dl>
          {clinic.phone && <Phone phone={clinic.phone} name={clinic.owner ?? clinic.name} />}

          <section aria-label="Plan" className="grid gap-4 border-t pt-5">
            <FormField label="Plan">
              {(field) => (
                <NativeSelect {...field} value={plan.tier} onChange={(e) => set({ tier: e.target.value })} className="capitalize">
                  {[...new Set([...TIERS, saved.tier])].map((tier) => (
                    <option key={tier} value={tier}>{tier[0].toUpperCase() + tier.slice(1)}</option>
                  ))}
                </NativeSelect>
              )}
            </FormField>
            <FormField label="Works until" hint={saved.paid_until ? `Now: ${formatDay(saved.paid_until)}` : 'Now: no end date'}>
              {(field) => <DatePicker {...field} value={plan.paid_until} max={addDays(today, 1825)} onChange={(day) => set({ paid_until: day })} />}
            </FormField>
            <div role="group" aria-label="Quick choices" className="flex flex-wrap gap-2">
              {ends.map(({ label, day }) => (
                <ChoiceChip key={label} selected={changed && plan.paid_until === day} onClick={() => set({ paid_until: day })}>
                  {label}
                </ChoiceChip>
              ))}
            </div>
            <FormField label="Extra days after the end" hint="Everything still works in these days. After them the clinic can look, but not change anything.">
              {(field) => (
                <NativeSelect {...field} value={plan.grace_days} onChange={(e) => set({ grace_days: Number(e.target.value) })}>
                  {[...new Set([...GRACE, saved.grace_days])].sort((a, b) => a - b).map((days) => (
                    <option key={days} value={days}>{days === 0 ? 'None' : `${days} days`}</option>
                  ))}
                </NativeSelect>
              )}
            </FormField>
            <InlineError>{problem}</InlineError>
          </section>

          <section aria-label="Other actions" className="grid gap-2 border-t pt-5">
            {clinic.username && (
              <Button variant="outline" onClick={() => setAsking('reset')}>Reset the owner’s password</Button>
            )}
            {clinic.status !== 'read_only' && (
              <Button variant="outline" className="text-destructive" onClick={() => setAsking('pause')}>Pause this clinic</Button>
            )}
          </section>
        </div>
      </ResponsiveSheet>
      <ConfirmSheet
        open={asking === 'pause'}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Pause ${clinic.name}?`}
        description="From now on they can look at everything, but not add or change anything. Nothing is deleted. Choose a new end date to open it again."
        confirmLabel="Pause clinic"
        destructive
        onConfirm={async () => {
          await save.mutateAsync({ id: clinic.id, ...pausedPlan(saved.tier, today) })
          toast.success(`${clinic.name} is paused`)
          onClose()
        }}
      />
      <ConfirmSheet
        open={asking === 'reset'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Reset the owner’s password?"
        description={`Call ${clinic.owner ?? 'the owner'} back on the number you know first. They are signed out and get a temporary password, which you see once. 2-step login is turned off.`}
        confirmLabel="Reset password"
        destructive
        onConfirm={async () => setPassword(await reset.mutateAsync(clinic.id))}
      />
    </>
  )
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[7rem_1fr] gap-3">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-medium wrap-anywhere">{children}</dd>
  </div>
)
