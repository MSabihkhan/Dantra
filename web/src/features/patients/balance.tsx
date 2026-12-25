import { Money } from '@/components/shared/money'

/** Plain words: what is owed, or that nothing is, or what the clinic holds. */
export function Balance({ amount }: { amount: number }) {
  if (amount === 0) return <span className="text-muted-foreground">Nothing to pay</span>
  return amount > 0 ? (
    <span className="font-medium">
      <Money amount={amount} /> to pay
    </span>
  ) : (
    <span className="font-medium text-warning">
      <Money amount={-amount} /> to give back
    </span>
  )
}
