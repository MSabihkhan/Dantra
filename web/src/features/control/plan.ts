import type { ClinicRow, Plan } from '@/api/control'
import { addDays, type DateText, daysBetween } from '@/lib/datetime'

/** 31 January plus one month is the last day of February. */
export function addMonths(day: DateText, months: number): DateText {
  const total = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + months
  const year = Math.floor(total / 12)
  const month = total % 12
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${year}-${pad(month + 1)}-${pad(Math.min(Number(day.slice(8, 10)), last))}`
}

/** Paying early loses no days; paying late starts today. */
export const startOfNext = (paidUntil: DateText | null, today: DateText): DateText =>
  paidUntil && paidUntil > today ? paidUntil : today

/** Ended yesterday with no extra days: the clinic can look but not change, from now on. */
export const pausedPlan = (tier: string, today: DateText): Plan => ({ tier, paid_until: addDays(today, -1), grace_days: 0 })

export const ENDS_SOON_DAYS = 7
export const endsSoon = (clinic: ClinicRow, today: DateText): boolean =>
  clinic.status === 'active' && !!clinic.paid_until && daysBetween(today, clinic.paid_until) <= ENDS_SOON_DAYS

/** Who needs a call first: in the extra days, ending soon, working, and ended last. Newest first in each. */
export function sortClinics(clinics: ClinicRow[], today: DateText): ClinicRow[] {
  const rank = (c: ClinicRow) => (c.status === 'grace' ? 0 : endsSoon(c, today) ? 1 : c.status === 'active' ? 2 : 3)
  return [...clinics].sort((a, b) => rank(a) - rank(b) || b.id - a.id)
}

export function matches(clinic: ClinicRow, text: string): boolean {
  const wanted = text.trim().toLowerCase()
  const digits = wanted.replace(/\D/g, '').replace(/^0+/, '')
  return (
    [clinic.name, clinic.owner, clinic.username, clinic.email].some((v) => v?.toLowerCase().includes(wanted)) ||
    (digits.length > 2 && !!clinic.phone?.includes(digits))
  )
}
