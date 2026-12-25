import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useChangePassword } from '@/api/auth'
import { errorMessage, hasCode } from '@/api/client'
import { FormField } from '@/components/shared/form-field'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { showFormError } from '@/lib/forms'

const schema = z
  .object({
    current_password: z.string().min(1, 'Write your current password.'),
    new_password: z.string().min(10, 'Use at least 10 characters.'),
    again: z.string(),
  })
  .refine((v) => v.new_password === v.again, { path: ['again'], message: 'The two passwords are not the same.' })
  .refine((v) => v.new_password !== v.current_password, { path: ['new_password'], message: 'Choose a different password.' })

export function PasswordForm({ onDone }: { onDone: () => void }) {
  const changePassword = useChangePassword()
  const [problem, setProblem] = useState<string | null>(null)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { current_password: '', new_password: '', again: '' },
  })
  const { errors, isSubmitting } = form.formState

  const submit = form.handleSubmit(async ({ current_password, new_password }) => {
    setProblem(null)
    try {
      await changePassword.mutateAsync({ current_password, new_password })
      onDone()
    } catch (error) {
      if (hasCode(error, 'bad_login')) return form.setError('current_password', { message: errorMessage(error) })
      setProblem(showFormError(error, form.setError, ['current_password', 'new_password']))
    }
  })

  return (
    <form noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
      <FormField label="Current password" error={errors.current_password?.message}>
        {(field) => <Input {...field} {...form.register('current_password')} type="password" autoComplete="current-password" />}
      </FormField>
      <FormField label="New password" hint="At least 10 characters. Three random words work well." error={errors.new_password?.message}>
        {(field) => <Input {...field} {...form.register('new_password')} type="password" autoComplete="new-password" />}
      </FormField>
      <FormField label="New password again" error={errors.again?.message}>
        {(field) => <Input {...field} {...form.register('again')} type="password" autoComplete="new-password" />}
      </FormField>
      <InlineError>{problem}</InlineError>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving...' : 'Save new password'}
      </Button>
    </form>
  )
}
