import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { type Patient, useCreatePatient } from '@/api/patients'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { orNull, showFormError } from '@/lib/forms'
import { FormField } from './form-field'
import { InlineError } from './states'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Write the full name.'),
  phone: z.string().refine((v) => v.replace(/\D/g, '').length >= 10, 'Write the full phone number, like 0300 1234567.'),
  email: z.union([z.literal(''), z.email('Check the email address.')]),
  medical_alerts: z.string(),
  contact_consent: z.boolean(),
})

interface NewPatientFormProps {
  /** What was typed in the search box: a name or a phone number. */
  startWith?: string
  onCreated: (patient: Patient) => void
  onCancel: () => void
}

/** The shortest way to register someone. The rest is filled in later on the patient's page. */
export function NewPatientForm({ startWith = '', onCreated, onCancel }: NewPatientFormProps) {
  const looksLikePhone = /^[\d\s+-]+$/.test(startWith) && startWith !== ''
  const createPatient = useCreatePatient()
  const [problem, setProblem] = useState<string | null>(null)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: looksLikePhone ? '' : startWith,
      phone: looksLikePhone ? startWith : '',
      email: '',
      medical_alerts: '',
      contact_consent: false, // ticked only after asking the patient
    },
  })
  const { errors } = form.formState

  const submit = form.handleSubmit(async (values) => {
    setProblem(null)
    try {
      onCreated(
        await createPatient.mutateAsync({
          ...values,
          email: orNull(values.email),
          medical_alerts: orNull(values.medical_alerts),
        }),
      )
    } catch (error) {
      setProblem(showFormError(error, form.setError, ['full_name', 'phone', 'email', 'medical_alerts']))
    }
  })

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.stopPropagation() // it can sit inside another form
        void submit(e)
      }}
    >
      <FormField label="Full name" error={errors.full_name?.message}>
        {(field) => (
          <Input {...field} {...form.register('full_name')} autoComplete="off" autoCapitalize="words" autoFocus={!startWith || looksLikePhone} />
        )}
      </FormField>
      <FormField label="Phone" error={errors.phone?.message}>
        {(field) => (
          <Input
            {...field}
            {...form.register('phone')}
            type="tel"
            autoComplete="off"
            placeholder="0300 1234567"
            autoFocus={!!startWith && !looksLikePhone}
          />
        )}
      </FormField>
      <FormField label="Medical alerts" optional hint="Allergies, blood thinners, diabetes, pregnancy" error={errors.medical_alerts?.message}>
        {(field) => <Input {...field} {...form.register('medical_alerts')} autoComplete="off" />}
      </FormField>
      <FormField label="Email" optional error={errors.email?.message}>
        {(field) => <Input {...field} {...form.register('email')} type="email" autoComplete="off" autoCapitalize="none" />}
      </FormField>
      <Controller
        control={form.control}
        name="contact_consent"
        render={({ field }) => (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <Checkbox checked={field.value} onCheckedChange={(on) => field.onChange(on === true)} />
            Patient agrees to calls and messages from the clinic
          </label>
        )}
      />
      <InlineError>{problem}</InlineError>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Go back
        </Button>
        <Button type="submit" disabled={createPatient.isPending}>
          {createPatient.isPending ? 'Saving...' : 'Add patient'}
        </Button>
      </div>
    </form>
  )
}
