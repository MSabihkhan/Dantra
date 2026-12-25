import { useState } from 'react'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { clinicApi, type Staff, useBranches, useChairs, useStaff } from '@/api/clinic'
import { useApiMutation } from '@/api/hooks'
import { ChoiceChip, Stepper } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { Input } from '@/components/ui/input'
import { orNull } from '@/lib/forms'
import { StepFrame } from './parts'

const MOST = 20

/** Address, chairs, and whether the owner is also a dentist. */
export function ClinicStep({ onNext }: { onNext: () => void }) {
  const me = useMe()
  const branch = useBranches().data![0]
  const have = useChairs().data!.filter((c) => c.branch_id === branch.id).length
  const owner = useStaff().data!.find((s) => s.id === me.staff_id)!
  const [address, setAddress] = useState(branch.address ?? '')
  const [phone, setPhone] = useState(branch.phone ?? '')
  const [count, setCount] = useState(Math.max(have, 1))
  const [treats, setTreats] = useState(owner.takes_patients)

  const save = useApiMutation(async () => {
    await clinicApi.updateBranch({ ...branch, address: orNull(address), phone: orNull(phone) })
    if (treats !== owner.takes_patients) await clinicApi.updateStaff({ ...staffFields(owner), takes_patients: treats })
    // Counted again, so pressing Continue after a lost connection does not add the same chairs twice.
    const chairs = (await clinicApi.chairs(branch.id)).length
    for (let n = chairs + 1; n <= count; n++) await clinicApi.createChair({ branch_id: branch.id, name: `Chair ${n}` })
  })

  return (
    <StepFrame
      title="Your clinic"
      text="Patients see the address and phone on their page."
      busy={save.isPending}
      problem={save.isError ? errorMessage(save.error) : undefined}
      onContinue={() => save.mutate(undefined, { onSuccess: onNext })}
    >
      <FormField label="Address" optional>
        {(field) => <Input {...field} value={address} maxLength={300} autoComplete="street-address" onChange={(e) => setAddress(e.target.value)} />}
      </FormField>
      <FormField label="Clinic phone" optional>
        {(field) => <Input {...field} type="tel" value={phone} maxLength={60} placeholder="042 35761234" onChange={(e) => setPhone(e.target.value)} />}
      </FormField>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">How many dental chairs?</p>
        <Stepper
          label="Dental chairs"
          text={`${count} ${count === 1 ? 'chair' : 'chairs'}`}
          onLess={count > Math.max(have, 1) ? () => setCount(count - 1) : undefined}
          onMore={count < MOST ? () => setCount(count + 1) : undefined}
        />
      </div>
      <div role="group" aria-label="Do you treat patients yourself?" className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">Do you treat patients yourself?</p>
        <div className="flex gap-2">
          <ChoiceChip selected={treats} onClick={() => setTreats(true)}>
            Yes
          </ChoiceChip>
          <ChoiceChip selected={!treats} onClick={() => setTreats(false)}>
            No
          </ChoiceChip>
        </div>
      </div>
    </StepFrame>
  )
}

/** Without the username: the server refuses fields it does not know. */
const staffFields = ({ id, full_name, phone, role, active }: Staff) => ({ id, full_name, phone, role, active })
