import type { TimeOff, WorkingHours } from '@/api/clinic'
import type { Visit } from '@/api/schedule'
import { addDays, clockOf, dateOf, formatDay, formatTime, joinDateTime, weekdayOf } from '@/lib/datetime'
import { endsNextDay, weekOn } from './week'

/** When a working day begins: midnight, or later when the shift of the evening before is still running. */
function dayBegins(hours: WorkingHours[], day: string): string {
  const before = addDays(day, -1)
  const lateEnds = weekOn(hours, before)[weekdayOf(before) - 1].filter(endsNextDay).map((shift) => shift.end)
  return joinDateTime(day, lateEnds.sort().at(-1) ?? '00:00')
}

/** Whole days off, from the first to the last. A night shift belongs to the day it starts on. */
export const wholeDays = (hours: WorkingHours[], first: string, last: string) => ({
  starts_at: dayBegins(hours, first),
  ends_at: dayBegins(hours, addDays(last, 1)),
})

type Range = Pick<TimeOff, 'starts_at' | 'ends_at'>

export function describeRange({ starts_at, ends_at }: Range): string {
  const [first, last] = [dateOf(starts_at), dateOf(ends_at)]
  if (clockOf(starts_at) === '00:00' && clockOf(ends_at) === '00:00') {
    const lastFull = addDays(last, -1)
    return first === lastFull ? `${formatDay(first)}, all day` : `${formatDay(first)} to ${formatDay(lastFull)}`
  }
  const from = `${formatDay(first)}, ${formatTime(starts_at)}`
  return first === last ? `${from} to ${formatTime(ends_at)}` : `${from} to ${formatDay(last)}, ${formatTime(ends_at)}`
}

/** The same rule as visits_hit_by_time_off on the server. */
export const isHit = (visit: Visit, off: Omit<TimeOff, 'id' | 'reason'>): boolean =>
  (visit.status === 'booked' || visit.status === 'confirmed') &&
  (!off.branch_id || visit.branch_id === off.branch_id) &&
  (!off.dentist_id || visit.dentist_id === off.dentist_id) &&
  (!off.chair_id || visit.chair_id === off.chair_id) &&
  visit.starts_at < off.ends_at &&
  visit.ends_at > off.starts_at
