import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

/** Never animated: an amount that counts up is a wrong amount until it stops. */
export function Money({ amount, className }: { amount: number; className?: string }) {
  return <span className={cn('tabular-nums whitespace-nowrap', className)}>{formatMoney(amount)}</span>
}
