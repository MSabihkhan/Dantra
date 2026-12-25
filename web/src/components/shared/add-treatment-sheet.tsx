import { useState } from 'react'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { useDentists } from '@/api/clinic'
import { type Job, useCreateJob, useProcedures } from '@/api/jobs'
import { usePatient } from '@/api/patients'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatMinutes } from '@/lib/datetime'
import { orNull } from '@/lib/forms'
import { formatMoney, parseMoney } from '@/lib/money'
import { can } from '@/lib/permissions'
import { FormField, NativeSelect } from './form-field'
import { MedicalAlert } from './medical-alert'
import { ResponsiveSheet } from './responsive-sheet'
import { InlineError } from './states'

interface AddTreatmentSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  patient: { id: number; full_name: string }
  /** The finished checkup this comes from. Without one, a written reason is asked for. */
  checkupId?: number
  /** What the dentist wrote at the checkup. */
  advice?: string | null
  onAdded?: (job: Job) => void
}

/** FDI tooth numbers: 11-48 for adults, 51-85 for children. */
const isTooth = (text: string) => /^([1-4][1-8]|[5-8][1-5])$/.test(text)

export function AddTreatmentSheet(props: AddTreatmentSheetProps) {
  return props.open ? <OpenAddTreatmentSheet {...props} /> : null
}

function OpenAddTreatmentSheet({ onOpenChange, patient, checkupId, advice, onAdded }: AddTreatmentSheetProps) {
  const me = useMe()
  const procedures = useProcedures()
  const dentists = useDentists()
  const createJob = useCreateJob()
  // Some lists come without alerts, so always look them up before choosing a treatment.
  const fullPatient = usePatient(patient.id)
  const [procedureId, setProcedureId] = useState('')
  const [tooth, setTooth] = useState('')
  const [dentistId, setDentistId] = useState('')
  const [discount, setDiscount] = useState('')
  const [skipReason, setSkipReason] = useState('')
  const [tried, setTried] = useState(false)
  const [problem, setProblem] = useState('')

  const procedure = procedures.data?.find((p) => p.id === Number(procedureId))
  const off = discount.trim() ? parseMoney(discount) : 0
  const errors = {
    procedure: procedure ? undefined : 'Choose a treatment.',
    tooth: !tooth.trim() || isTooth(tooth.trim()) ? undefined : 'Use the tooth number, like 36.',
    discount:
      off === null ? 'Write a whole number.' : procedure && off > procedure.default_price ? 'More than the price.' : undefined,
    skipReason: checkupId !== undefined || skipReason.trim() ? undefined : 'Write why there is no checkup.',
  }

  async function save() {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setProblem('')
    try {
      const job = await createJob.mutateAsync({
        patient_id: patient.id,
        procedure_id: Number(procedureId),
        tooth: orNull(tooth),
        dentist_id: dentistId ? Number(dentistId) : null,
        discount: off ?? 0,
        ...(checkupId !== undefined ? { checkup_session_id: checkupId } : { checkup_skip_reason: skipReason.trim() }),
      })
      onOpenChange(false)
      onAdded?.(job)
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={onOpenChange}
      title="Add treatment"
      description={patient.full_name}
      footer={
        <Button onClick={() => void save()} disabled={createJob.isPending}>
          {createJob.isPending ? 'Saving...' : 'Add treatment'}
        </Button>
      }
    >
      <div className="grid gap-4">
        <MedicalAlert text={fullPatient.data?.medical_alerts} variant="box" />
        {advice && (
          <div className="rounded-lg bg-muted px-3 py-2.5 text-sm">
            <p className="font-medium">Dentist's advice</p>
            <p className="mt-0.5 whitespace-pre-wrap">{advice}</p>
          </div>
        )}
        <FormField
          label="Treatment"
          error={tried ? errors.procedure : undefined}
          hint={
            procedure &&
            `${formatMoney(procedure.default_price)}, ${formatMinutes(procedure.default_minutes)}, ${procedure.default_sessions} ${procedure.default_sessions === 1 ? 'visit' : 'visits'}`
          }
        >
          {(field) => (
            <NativeSelect {...field} value={procedureId} onChange={(e) => setProcedureId(e.target.value)}>
              <option value="">{procedures.isLoading ? 'Loading...' : 'Choose from the price list'}</option>
              {procedures.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Tooth" optional error={tried ? errors.tooth : undefined}>
            {(field) => (
              <Input {...field} inputMode="numeric" maxLength={2} placeholder="36" value={tooth} onChange={(e) => setTooth(e.target.value)} />
            )}
          </FormField>
          <FormField label="Dentist" optional>
            {(field) => (
              <NativeSelect {...field} value={dentistId} onChange={(e) => setDentistId(e.target.value)}>
                <option value="">Anyone</option>
                {dentists.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
        </div>
        {can(me.role, 'discount.set') && (
          <FormField label="Discount in Rs" optional error={tried ? errors.discount : undefined}>
            {(field) => (
              <Input {...field} inputMode="numeric" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            )}
          </FormField>
        )}
        {checkupId === undefined && (
          <FormField
            label="Why is there no checkup?"
            hint="For example: already in treatment here, or checked at another clinic."
            error={tried ? errors.skipReason : undefined}
          >
            {(field) => <Input {...field} value={skipReason} onChange={(e) => setSkipReason(e.target.value)} />}
          </FormField>
        )}
        <InlineError>{problem || (procedures.isError && errorMessage(procedures.error))}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
