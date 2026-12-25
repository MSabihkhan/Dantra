import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation } from 'react-router'
import { z } from 'zod'
import { authApi, useSession, useSetMe } from '@/api/auth'
import { errorMessage, hasCode } from '@/api/client'
import { useSignupInfo } from '@/api/signup'
import { FormField } from '@/components/shared/form-field'
import { PasswordInput } from '@/components/shared/password-input'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthCard } from './auth-card'

const schema = z.object({
  username: z.string().trim().min(1, 'Write your username.'),
  password: z.string().min(1, 'Write your password.'),
  code: z.string(),
})

export default function LoginPage() {
  const session = useSession()
  const setMe = useSetMe()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [needsCode, setNeedsCode] = useState(false)
  const signup = useSignupInfo()
  const [problem, setProblem] = useState('')
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { username: '', password: '', code: '' } })
  const { errors, isSubmitting } = form.formState

  if (session.data) return <Navigate to={from} replace />

  const submit = form.handleSubmit(async ({ username, password, code }) => {
    setProblem('')
    if (needsCode && !/^\d{6}$/.test(code.trim())) {
      return form.setError('code', { message: 'Write the 6 numbers from your phone app.' })
    }
    try {
      setMe(await authApi.login({ username, password, ...(needsCode && { code: code.trim() }) }))
    } catch (error) {
      if (hasCode(error, 'code_required')) return setNeedsCode(true)
      if (hasCode(error, 'bad_code')) return form.setError('code', { message: errorMessage(error) })
      setProblem(errorMessage(error))
    }
  })

  return (
    <AuthCard title={needsCode ? 'Enter your code' : 'Sign in'} text={needsCode ? 'Open the code app on your phone.' : undefined} busy={isSubmitting}>
      <form noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
        {/* Kept in the page while asking for the code, so password managers still work. */}
        <div className={needsCode ? 'hidden' : 'grid gap-4'}>
          <FormField label="Username" error={errors.username?.message}>
            {(field) => (
              <Input {...field} {...form.register('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus />
            )}
          </FormField>
          <FormField label="Password" error={errors.password?.message}>
            {(field) => <PasswordInput {...field} {...form.register('password')} autoComplete="current-password" />}
          </FormField>
        </div>
        {needsCode && (
          <FormField label="6-digit code" error={errors.code?.message}>
            {(field) => (
              <Input
                {...field}
                {...form.register('code')}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                className="font-mono tracking-[0.3em]"
              />
            )}
          </FormField>
        )}
        <InlineError>{problem}</InlineError>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
        {needsCode ? (
          <Button type="button" variant="ghost" onClick={() => setNeedsCode(false)}>
            Go back
          </Button>
        ) : (
          <div className="grid gap-1 text-center text-sm text-muted-foreground">
            <p>Forgot your password? Ask the clinic owner to reset it.</p>
            {signup.data?.open && (
              <p>
                New clinic?{' '}
                <Link to="/signup" className="inline-block py-3 font-medium text-primary underline-offset-4 hover:underline">
                  Try it free for {signup.data.trial_days} days
                </Link>
              </p>
            )}
          </div>
        )}
      </form>
    </AuthCard>
  )
}
