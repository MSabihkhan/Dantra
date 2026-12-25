import type { PilotReport } from '@/api/admin'
import type { MonthlyRow } from '@/api/money'
import { addDays, type DateText } from '@/lib/datetime'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-01" -> "January 2026" */
export const monthName = (month: string): string => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`

/** Every month from the first with money until `current`, newest first. Quiet months count as zero. */
export function fillMonths(rows: MonthlyRow[], current: string): MonthlyRow[] {
  const known = new Map(rows.map((row) => [row.month, row]))
  const first = rows.reduce((min, row) => (row.month < min ? row.month : min), current)
  const last = rows.reduce((max, row) => (row.month > max ? row.month : max), current)
  const all: MonthlyRow[] = []
  for (let month = first; month <= last; month = addDays(`${month}-28`, 5).slice(0, 7)) {
    all.push(known.get(month) ?? { month, income: 0, expense: 0, profit: 0 })
  }
  return all.reverse()
}

export type Period = 'week' | 'month' | 'this_month' | 'custom'
export function periodDays(period: Exclude<Period, 'custom'>, today: DateText): { from: DateText; to: DateText } {
  if (period === 'this_month') return { from: `${today.slice(0, 7)}-01`, to: today }
  return { from: addDays(today, period === 'week' ? -6 : -29), to: today }
}

/** Kinds of double-booking first; other reasons a booking was refused after them. */
const DOUBLE_BOOKINGS: Record<string, string> = {
  dentist_clash: 'The dentist was already busy',
  chair_clash: 'The chair was already taken',
  patient_clash: 'The patient already had a visit then',
}
const OTHER_STOPS: Record<string, string> = {
  outside_hours: "Outside the dentist's working hours",
  time_off: 'During time off or a holiday',
  checkup_needed: 'Treatment without a checkup first',
  job_not_open: 'The treatment was already finished',
  not_a_dentist: 'The staff member does not see patients',
}

export interface Stop { code: string; label: string; count: number }
export function sortStops(refusals: PilotReport['refusals']): { double: Stop[]; other: Stop[] } {
  const named = refusals.map(({ code, count }) => ({ code, count, label: DOUBLE_BOOKINGS[code] ?? OTHER_STOPS[code] ?? 'Another booking rule' }))
  return { double: named.filter((s) => s.code in DOUBLE_BOOKINGS), other: named.filter((s) => !(s.code in DOUBLE_BOOKINGS)) }
}

/** Of the patients who were expected and whose visit is over, how many did not come. Null when there are none. */
export function noShowPercent({ completed, no_shows }: Pick<PilotReport, 'completed' | 'no_shows'>): number | null {
  const expected = completed + no_shows
  return expected === 0 ? null : Math.round((no_shows / expected) * 100)
}
