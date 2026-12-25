import { parseMoney } from '@/lib/money'

interface OpenLine {
  job_id: number
  balance: number
}
interface Amounts {
  lines: { job_id: number; amount: number }[]
  total: number
  /** job_id -> what is wrong with the typed amount. */
  errors: Record<number, string>
}

/** Turns what was typed next to each treatment into payment lines. Empty and 0 mean "not now". */
export function readAmounts(open: OpenLine[], typed: Record<number, string>): Amounts {
  const result: Amounts = { lines: [], total: 0, errors: {} }
  for (const { job_id, balance } of open) {
    const text = typed[job_id]?.trim()
    if (!text) continue
    const amount = parseMoney(text)
    if (amount === null) result.errors[job_id] = 'Write a whole number.'
    else if (amount > balance) result.errors[job_id] = 'More than is owed.'
    else if (amount > 0) {
      result.lines.push({ job_id, amount })
      result.total += amount
    }
  }
  return result
}

/** The drawer, in words. */
export function drawerResult(difference: number): { label: string; ok: boolean } {
  if (difference === 0) return { label: 'Cash matches', ok: true }
  return { label: difference < 0 ? 'Cash is short by' : 'Too much cash by', ok: false }
}
