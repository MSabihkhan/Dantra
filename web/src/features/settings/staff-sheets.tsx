import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import type { Role } from '@/api/auth'
import { errorMessage, hasCode } from '@/api/client'
import { type Staff, type StaffCreate, useCreateStaff, useResetPassword, useUpdateStaff } from '@/api/clinic'
import { ChoiceChip } from '@/components/shared/choices'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useReadOnly } from '@/hooks/use-read-only'
import { orNull, showFormError } from '@/lib/forms'
import { formatPhone } from '@/lib/phone'
import { SwitchRow } from './parts'
import { SignInDetails, TemporaryPassword } from './password-fields'
import { usernameFrom } from './passwords'

// oxlint-disable-next-line react/only-export-components
export const ROLE_NAMES: Record<Role, string> = { owner: 'Owner', dentist: 'Dentist', receptionist: 'Receptionist' }
const ROLES: { value: Role; about: string }[] = [
  { value: 'receptionist', about: 'Books visits, takes payments and makes calls. Cannot see the dentist’s notes or change settings.' },
  { value: 'dentist', about: 'Books visits, writes notes and the dental chart. Cannot see money.' },
  { value: 'owner', about: 'Can do and see everything, also settings and reports.' },
]

const MORNING = 'Today’s visits arrive here every morning, 1 hour before work starts. We switch emails on for each clinic.'

const fields = {
  full_name: z.string().trim().min(2, 'Write the full name.'),
  phone: z.string().refine((v) => !v.trim() || v.replace(/\D/g, '').length >= 10, 'Write the full phone number, like 0300 1234567.'),
  email: z.union([z.literal(''), z.email('Check the email address.')]),
  role: z.enum(['owner', 'dentist', 'receptionist']),
  takes_patients: z.boolean(),
}
const addSchema = z.object({
  ...fields,
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}$/, 'Use 3 or more letters or numbers, without spaces.'),
  temporary_password: z.string().min(10, 'Use at least 10 characters.').max(128, 'This is too long.'),
})
const editSchema = z.object(fields)

interface RoleChoiceProps {
  role: Role
  takesPatients: boolean
  error?: string
  /** The owner cannot take away their own rights here by mistake. */
  locked?: boolean
  onChange: (role: Role, takesPatients: boolean) => void
}
function RoleChoice({ role, takesPatients, error, locked, onChange }: RoleChoiceProps) {
  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Role" className="grid gap-2">
        <p className="text-sm font-medium">Role</p>
        <div className="flex flex-wrap gap-2">
          {ROLES.map(({ value }) => (
            <ChoiceChip
              key={value}
              selected={role === value}
              disabled={locked && role !== value}
              onClick={() => onChange(value, value === 'dentist' || (value === 'owner' && takesPatients))}
            >
              {ROLE_NAMES[value]}
            </ChoiceChip>
          ))}
        </div>
        <p className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
          {error ?? (locked ? 'Only another owner can change your role.' : ROLES.find((r) => r.value === role)!.about)}
        </p>
      </div>
      <SwitchRow
        label="Sees patients"
        hint="Can be chosen as the dentist for a visit"
        checked={takesPatients}
        onChange={(on) => onChange(role, on)}
      />
    </div>
  )
}

/** Mount it only while it is open. */
export function AddStaffSheet({ onClose }: { onClose: () => void }) {
  const create = useCreateStaff()
  const [problem, setProblem] = useState<string | null>(null)
  const [added, setAdded] = useState<{ person: Staff; password: string } | null>(null)
  const form = useForm<StaffCreate & { phone: string; email: string }>({
    resolver: zodResolver(addSchema),
    defaultValues: { full_name: '', phone: '', email: '', role: 'receptionist', takes_patients: false, username: '', temporary_password: '' },
  })
  const { errors, dirtyFields } = form.formState
  const takesPatients = useWatch({ control: form.control, name: 'takes_patients' })

  const submit = form.handleSubmit(async (values) => {
    setProblem(null)
    try {
      const person = await create.mutateAsync({ ...values, phone: orNull(values.phone), email: orNull(values.email) })
      setAdded({ person, password: values.temporary_password })
    } catch (error) {
      if (hasCode(error, 'already_exists')) return form.setError('username', { message: errorMessage(error) }, { shouldFocus: true })
      setProblem(showFormError(error, form.setError, ['full_name', 'phone', 'email', 'role', 'username', 'temporary_password']))
    }
  })

  if (added) {
    return (
      <ResponsiveSheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={`${added.person.full_name} can sign in now`}
        footer={<Button onClick={onClose}>I have saved it</Button>}
      >
        <SignInDetails name={added.person.full_name} username={added.person.username} password={added.password} />
      </ResponsiveSheet>
    )
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add staff"
      footer={
        <Button disabled={create.isPending} onClick={() => void submit()}>
          {create.isPending ? 'Saving...' : 'Add staff member'}
        </Button>
      }
    >
      <form noValidate className="grid gap-5" onSubmit={(e) => void submit(e)}>
        <FormField label="Full name" error={errors.full_name?.message}>
          {(field) => (
            <Input
              {...field}
              {...form.register('full_name', {
                // Suggest a username until they type their own.
                onChange: (e) => !dirtyFields.username && form.setValue('username', usernameFrom(e.target.value)),
              })}
              autoComplete="off"
              autoCapitalize="words"
            />
          )}
        </FormField>
        <FormField label="Phone" optional error={errors.phone?.message}>
          {(field) => <Input {...field} {...form.register('phone')} type="tel" autoComplete="off" placeholder="0300 1234567" />}
        </FormField>
        <FormField label="Email" optional hint={takesPatients ? MORNING : undefined} error={errors.email?.message}>
          {(field) => <Input {...field} {...form.register('email')} type="email" autoComplete="off" autoCapitalize="none" />}
        </FormField>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <RoleChoice
              role={field.value}
              takesPatients={takesPatients}
              error={errors.role?.message}
              onChange={(role, seesPatients) => {
                field.onChange(role)
                form.setValue('takes_patients', seesPatients)
              }}
            />
          )}
        />
        <FormField label="Username" hint="They type this to sign in." error={errors.username?.message}>
          {(field) => (
            <Input {...field} {...form.register('username')} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          )}
        </FormField>
        <Controller
          control={form.control}
          name="temporary_password"
          render={({ field }) => (
            <TemporaryPassword
              value={field.value}
              error={errors.temporary_password?.message}
              onChange={(text) => form.setValue('temporary_password', text, { shouldValidate: form.formState.isSubmitted })}
            />
          )}
        />
        <InlineError>{problem}</InlineError>
        <button type="submit" hidden />
      </form>
    </ResponsiveSheet>
  )
}

interface EditStaffSheetProps {
  person: Staff
  isMe: boolean
  onClose: () => void
}
/** Mount it only while it is open. */
export function EditStaffSheet({ person, isMe, onClose }: EditStaffSheetProps) {
  const readOnly = useReadOnly()
  const update = useUpdateStaff()
  const [problem, setProblem] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'password' | 'off' | null>(null)
  const form = useForm({
    resolver: zodResolver(editSchema),
    defaultValues: {
      full_name: person.full_name,
      phone: person.phone ? formatPhone(person.phone) : '',
      email: person.email ?? '',
      role: person.role,
      takes_patients: person.takes_patients,
    },
  })
  const { errors } = form.formState
  const takesPatients = useWatch({ control: form.control, name: 'takes_patients' })

  const save = (values: z.infer<typeof editSchema>, active: boolean) =>
    update.mutateAsync({ id: person.id, ...values, phone: orNull(values.phone), email: orNull(values.email), active })

  const submit = form.handleSubmit(async (values) => {
    setProblem(null)
    try {
      await save(values, person.active)
      toast.success('Saved')
      onClose()
    } catch (error) {
      setProblem(showFormError(error, form.setError, ['full_name', 'phone', 'email', 'role']))
    }
  })

  /** Changes only the switch, not half-typed fields. */
  async function setActive(active: boolean) {
    await update.mutateAsync({
      id: person.id,
      full_name: person.full_name,
      phone: person.phone,
      email: person.email,
      role: person.role,
      takes_patients: person.takes_patients,
      active,
    })
    toast.success(active ? `${person.full_name} can sign in again` : `${person.full_name} is switched off`)
    onClose()
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={person.full_name}
      description={person.username ? `Username: ${person.username}` : undefined}
      footer={
        <Button disabled={update.isPending || readOnly} onClick={() => void submit()}>
          {update.isPending ? 'Saving...' : 'Save changes'}
        </Button>
      }
    >
      <form noValidate className="grid gap-5" onSubmit={(e) => void submit(e)}>
        <FormField label="Full name" error={errors.full_name?.message}>
          {(field) => <Input {...field} {...form.register('full_name')} autoComplete="off" autoCapitalize="words" />}
        </FormField>
        <FormField label="Phone" optional error={errors.phone?.message}>
          {(field) => <Input {...field} {...form.register('phone')} type="tel" autoComplete="off" placeholder="0300 1234567" />}
        </FormField>
        <FormField label="Email" optional hint={takesPatients ? MORNING : undefined} error={errors.email?.message}>
          {(field) => <Input {...field} {...form.register('email')} type="email" autoComplete="off" autoCapitalize="none" />}
        </FormField>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <RoleChoice
              role={field.value}
              takesPatients={takesPatients}
              error={errors.role?.message}
              locked={isMe}
              onChange={(role, seesPatients) => {
                field.onChange(role)
                form.setValue('takes_patients', seesPatients)
              }}
            />
          )}
        />
        <InlineError>{problem}</InlineError>
        <button type="submit" hidden />
      </form>

      {isMe ? (
        <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">To change your own password, open your account page.</p>
      ) : (
        <div className="mt-5 grid gap-2 border-t pt-4 min-[400px]:grid-cols-2">
          <Button variant="outline" disabled={readOnly || !person.active || !person.username} onClick={() => setSheet('password')}>
            Reset password
          </Button>
          {person.active ? (
            <Button variant="destructive" disabled={readOnly} onClick={() => setSheet('off')}>
              Switch off
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={readOnly || update.isPending}
              onClick={() => void setActive(true).catch((error) => setProblem(errorMessage(error)))}
            >
              Switch on again
            </Button>
          )}
        </div>
      )}

      {sheet === 'password' && <ResetPasswordSheet person={person} onClose={() => setSheet(null)} />}
      <ConfirmSheet
        open={sheet === 'off'}
        onOpenChange={(open) => !open && setSheet(null)}
        title={`Switch off ${person.full_name}?`}
        description={
          person.takes_patients
            ? 'They are signed out and cannot sign in. Their booked visits stay on the calendar, so move those to another dentist.'
            : 'They are signed out and cannot sign in. Their past work stays saved. You can switch them on again later.'
        }
        confirmLabel="Switch off"
        destructive
        onConfirm={() => setActive(false)}
      />
    </ResponsiveSheet>
  )
}

function ResetPasswordSheet({ person, onClose }: { person: Staff; onClose: () => void }) {
  const reset = useResetPassword()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState(false)

  async function save() {
    if (password.length < 10) return setError('Use at least 10 characters.')
    setError(undefined)
    setProblem('')
    try {
      await reset.mutateAsync({ id: person.id, temporary_password: password })
      setSaved(true)
    } catch (caught) {
      setProblem(errorMessage(caught))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={saved ? 'New password saved' : 'Reset password'}
      description={saved ? undefined : `${person.full_name} is signed out everywhere. 2-step sign in is turned off.`}
      footer={
        saved ? (
          <Button onClick={onClose}>I have saved it</Button>
        ) : (
          <Button disabled={reset.isPending} onClick={() => void save()}>
            {reset.isPending ? 'Saving...' : 'Save new password'}
          </Button>
        )
      }
    >
      {saved ? (
        <SignInDetails name={person.full_name} username={person.username} password={password} />
      ) : (
        <div className="grid gap-4">
          <TemporaryPassword value={password} onChange={setPassword} error={error} />
          <InlineError>{problem}</InlineError>
        </div>
      )}
    </ResponsiveSheet>
  )
}
