import { PAYMENT_METHODS, type PaymentMethod } from '@/api/money'
import { ChoiceChip } from '@/components/shared/choices'

interface MethodFieldProps {
  label: string
  value: PaymentMethod
  onChange: (method: PaymentMethod) => void
}
/** Cash, card, bank or wallet, as big buttons. */
export function MethodField({ label, value, onChange }: MethodFieldProps) {
  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(PAYMENT_METHODS) as PaymentMethod[]).map((method) => (
          <ChoiceChip key={method} selected={value === method} onClick={() => onChange(method)}>
            {PAYMENT_METHODS[method]}
          </ChoiceChip>
        ))}
      </div>
    </div>
  )
}
