import type { Slot } from '@/api/schedule'
import { dateOf } from '@/lib/datetime'
import { groupBy } from '@/lib/group'

/** The most the API gives in one answer. */
export const SLOT_LIMIT = 100
const DAYS_SHOWN = 3

/**
 * The API answers in 15-minute steps. That is too many buttons to scan, so show
 * the full and half hours, unless a day is nearly full and every time counts.
 */
export function slotsToShow(slots: Slot[]): { shown: Slot[]; lastDay: string | null } {
  let days = [...groupBy(slots, (slot) => dateOf(slot.starts_at)).values()]
  // A full answer may have been cut in the middle of its last day.
  if (slots.length === SLOT_LIMIT && days.length > 1) days = days.slice(0, -1)
  const shown = days.slice(0, DAYS_SHOWN).flatMap((day) => {
    const halfHours = day.filter((slot) => ['00', '30'].includes(slot.starts_at.slice(14, 16)))
    return halfHours.length >= 4 ? halfHours : day
  })
  return { shown, lastDay: shown.length ? dateOf(shown[shown.length - 1].starts_at) : null }
}
