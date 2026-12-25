import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate } from 'react-router'
import { z } from 'zod'
import { useSession, useSetMe } from '@/api/auth'
import { errorMessage, hasCode } from '@/api/client'
import { signupApi, useSignupInfo } from '@/api/signup'
import { ContactLink } from '@/components/shared/contact-link'
import { FormField } from '@/components/shared/form-field'
import { PasswordInput } from '@/components/shared/password-input'
import { InlineError, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthCard } from '@/features/auth/auth-card'
import { usernameFrom } from '@/features/settings/passwords'
import { showFormError } from '@/lib/forms'

const schema = z.object({
  clinic_name: z.string().trim().min(2, 'Write your clinic’s name.').max(120, 'This is too long.'),
  full_name: z.string().trim().min(2, 'Write your full name.').max(120, 'This is too long.'),
  phone: z.string().refine((v) => v.replace(/\D/g, '').length >= 10, 'Write the full number, like 0300 1234567.'),
  email: z.string().trim().regex(/^\S+@\S+\.\S+$/, 'Write your email, like name@example.com.'),
  username: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}$/, 'Use 3 or more letters or numbers, without spaces.'),
  password: z.string().min(10, 'Use at least 10 characters.').max(128, 'This is too long.'),
})

/** A new clinic registers itself, then goes straight on to its setup. */
export default function SignupPage() {
  const session = useSession()
  const info = useSignupInfo()
  const [created, setCreated] = useState(false)
  const [busy, setBusy] = useState(false)

  if (session.data) return <Navigate to={created ? '/setup' : '/'} replace />
  const open = info.data?.open
  return (
    <AuthCard
      title={open === false ? 'Sign-up is not open yet' : 'Create your clinic'}
      text={open ? `Free for ${info.data!.trial_days} days. No card needed.` : undefined}
      busy={busy}
    >
      <QueryView query={info} skeleton={<ListSkeleton rows={4} />}>
        {(data) =>
          data.open ? (
            <SignupForm onBusy={setBusy} onCreated={() => setCreated(true)} />
          ) : (
            <p className="text-muted-foreground [&_a]:py-3">New clinics are added by hand for now. Write to <ContactLink /> and we will set up your account.</p>
          )
        }
      </QueryView>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="inline-block py-3 font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthCard>
  )
}

function SignupForm({ onBusy, onCreated }: { onBusy: (busy: boolean) => void; onCreated: () => void }) {
  const setMe = useSetMe()
  const [problem, setProblem] = useState<string | null>(null)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { clinic_name: '', full_name: '', phone: '', email: '', username: '', password: '' },
  })
  const { errors, isSubmitting, dirtyFields } = form.formState

  const submit = form.handleSubmit(async (values) => {
    setProblem(null)
    onBusy(true)
    try {
      const me = await signupApi.create(values)
      onCreated()
      setMe(me)
    } catch (error) {
      if (hasCode(error, 'already_exists')) return form.setError('username', { message: errorMessage(error) }, { shouldFocus: true })
      setProblem(showFormError(error, form.setError, ['clinic_name', 'full_name', 'phone', 'email', 'username', 'password']))
    } finally {
      onBusy(false)
    }
  })

  return (
    <form noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Clinic name" error={errors.clinic_name?.message}>
          {(field) => <Input {...field} {...form.register('clinic_name')} autoComplete="organization" autoCapitalize="words" autoFocus />}
        </FormField>
        <FormField label="Your full name" error={errors.full_name?.message}>
          {(field) => (
            <Input
              {...field}
              {...form.register('full_name', {
                // Suggest a username until they type their own.
                onChange: (e) => !dirtyFields.username && form.setValue('username', usernameFrom(e.target.value)),
              })}
              autoComplete="name"
              autoCapitalize="words"
            />
          )}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Mobile number" error={errors.phone?.message}>
          {(field) => <Input {...field} {...form.register('phone')} type="tel" autoComplete="tel" placeholder="0300 1234567" />}
        </FormField>
        <FormField label="Email" error={errors.email?.message}>
          {(field) => <Input {...field} {...form.register('email')} type="email" autoComplete="email" autoCapitalize="none" />}
        </FormField>
      </div>
      <FormField label="Username" hint="You type this to sign in." error={errors.username?.message}>
        {(field) => <Input {...field} {...form.register('username')} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} />}
      </FormField>
      <FormField label="Password" hint="At least 10 characters. Three random words work well." error={errors.password?.message}>
        {(field) => <PasswordInput {...field} {...form.register('password')} autoComplete="new-password" />}
      </FormField>
      <InlineError>{problem}</InlineError>
      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Creating your clinic...' : 'Create my clinic'}
      </Button>
    </form>
  )
}
