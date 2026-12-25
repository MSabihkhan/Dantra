import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { type Patient, useUpdatePatient } from '@/api/patients'
import { DatePicker } from '@/components/shared/date-time'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { todayText } from '@/lib/datetime'
import { orNull, showFormError } from '@/lib/forms'
import { formatPhone } from '@/lib/phone'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Write the full name.'),
  phone: z.string().refine((v) => v.replace(/\D/g, '').length >= 10, 'Write the full phone number, like 0300 1234567.'),
  email: z.union([z.literal(''), z.email('Check the email address.')]),
  gender: z.string(),
  date_of_birth: z.string(),
  address: z.string(),
  medical_alerts: z.string(),
  contact_consent: z.boolean(),
})

/** Mount it only while it is open. */
export function EditPatientSheet({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const update = useUpdatePatient()
  const [problem, setProblem] = useState<string | null>(null)
  const { register, control, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: patient.full_name,
      phone: formatPhone(patient.phone),
      email: patient.email ?? '',
      gender: patient.gender ?? '',
      date_of_birth: patient.date_of_birth ?? '',
      address: patient.address ?? '',
      medical_alerts: patient.medical_alerts ?? '',
      contact_consent: patient.contact_consent,
    },
  })
  const { errors } = formState

  const submit = handleSubmit(async (values) => {
    setProblem(null)
    try {
      await update.mutateAsync({
        ...values,
        id: patient.id,
        email: orNull(values.email),
        gender: orNull(values.gender),
        date_of_birth: orNull(values.date_of_birth),
        address: orNull(values.address),
        medical_alerts: orNull(values.medical_alerts),
      })
      toast.success('Details saved')
      onClose()
    } catch (error) {
      setProblem(
        showFormError(error, setError, ['full_name', 'phone', 'email', 'gender', 'date_of_birth', 'address', 'medical_alerts']),
      )
    }
  })

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Edit details"
      description={`File ${patient.patient_no}`}
      desktop="side"
      footer={
        <Button type="submit" form="edit-patient" disabled={update.isPending}>
          {update.isPending ? 'Saving...' : 'Save details'}
        </Button>
      }
    >
      <form id="edit-patient" noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
        <FormField label="Full name" error={errors.full_name?.message}>
          {(field) => <Input {...field} {...register('full_name')} autoComplete="off" autoCapitalize="words" />}
        </FormField>
        <FormField label="Phone" error={errors.phone?.message}>
          {(field) => <Input {...field} {...register('phone')} type="tel" autoComplete="off" />}
        </FormField>
        <FormField
          label="Medical alerts"
          optional
          hint="Allergies, blood thinners, diabetes, pregnancy"
          error={errors.medical_alerts?.message}
        >
          {(field) => <Textarea {...field} {...register('medical_alerts')} className="min-h-16" />}
        </FormField>
        <FormField label="Email" optional error={errors.email?.message}>
          {(field) => <Input {...field} {...register('email')} type="email" autoComplete="off" autoCapitalize="none" />}
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Date of birth" optional error={errors.date_of_birth?.message}>
            {(field) => (
              <Controller
                control={control}
                name="date_of_birth"
                render={({ field: { value, onChange } }) => (
                  <DatePicker {...field} value={value || null} onChange={onChange} max={todayText()} farDates className="min-w-0" />
                )}
              />
            )}
          </FormField>
          <FormField label="Gender" optional error={errors.gender?.message}>
            {(field) => (
              <NativeSelect {...field} {...register('gender')}>
                <option value="">Not given</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </NativeSelect>
            )}
          </FormField>
        </div>
        <FormField label="Address" optional error={errors.address?.message}>
          {(field) => <Input {...field} {...register('address')} autoComplete="off" maxLength={300} />}
        </FormField>
        <Controller
          control={control}
          name="contact_consent"
          render={({ field }) => (
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <Checkbox checked={field.value} onCheckedChange={(on) => field.onChange(on === true)} />
              Patient agrees to calls and messages from the clinic
            </label>
          )}
        />
        <InlineError>{problem}</InlineError>
      </form>
    </ResponsiveSheet>
  )
}
