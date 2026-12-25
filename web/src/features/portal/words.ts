import type { PortalHome, PortalVisit } from '@/api/portal'
import { type DateText, daysBetween, formatTime, todayText, weekdayOf } from '@/lib/datetime'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** "Monday 4 January"; adds the year only when the day is far away, so nobody could mix it up. */
export function longDay(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const text = `${DAYS[weekdayOf(value.slice(0, 10)) - 1]} ${day} ${MONTHS[month - 1]}`
  return Math.abs(daysBetween(todayText(), value)) < 180 ? text : `${text} ${year}`
}
/** The time never breaks away from its AM or PM. */
export const longDayTime = (at: string): string => `${longDay(at)}, ${formatTime(at).replace(' ', '\u00a0')}`

/** "Today", "Tomorrow" or "In 5 days". */
export function howSoon(day: DateText): string {
  const days = daysBetween(todayText(), day)
  if (days <= 0) return 'Today'
  return days === 1 ? 'Tomorrow' : `In ${days} days`
}

export const visitName = (visit: PortalVisit): string =>
  visit.treatments.length ? [...new Set(visit.treatments)].join(', ') : visit.kind === 'checkup' ? 'Checkup' : 'Treatment'

export const clinicPhone = (home: PortalHome): string | null =>
  home.clinic.branches.find((branch) => branch.phone)?.phone ?? null

export interface VisitOptions {
  move: boolean
  cancel: boolean
  /** What to tell the patient under the buttons, or instead of them. */
  note: string | null
}

/** Which buttons a visit gets, and why one is missing. The server still decides. */
export function visitOptions(visit: PortalVisit, settings: PortalHome['settings'], now: string): VisitOptions {
  if (visit.status === 'arrived') return { move: false, cancel: false, note: null }
  const { move_mode, cancel_mode, change_cutoff_hours } = settings
  // One request at a time: while it waits, only what the patient can do alone is left.
  const move = visit.can_move && !(visit.request && move_mode === 'request')
  const cancel = visit.can_cancel && !(visit.request && cancel_mode === 'request')
  const until = change_cutoff_hours ? `until ${longDayTime(visit.change_deadline)}` : 'until your visit starts'

  let note: string | null = null
  if (visit.can_move && visit.can_cancel) {
    const does = move_mode === 'request' && cancel_mode === 'request' ? 'ask for a change' : 'change this'
    note = move || cancel ? `You can ${does} online ${until}.` : null
  }
  else if (visit.can_move) note = `You can ${move_mode === 'request' ? 'ask to move' : 'move'} this online ${until}. To cancel, please call the clinic.`
  else if (visit.can_cancel) note = `You can ${cancel_mode === 'request' ? 'ask to cancel' : 'cancel'} this online ${until}. To move it, please call the clinic.`
  else if (move_mode === 'off' && cancel_mode === 'off') note = 'To move or cancel this visit, please call the clinic.'
  else if (now > visit.change_deadline) {
    note = change_cutoff_hours
      ? `It is too late to change this visit online. The last time was ${longDayTime(visit.change_deadline)}. Please call the clinic.`
      : 'This visit can no longer be changed online. Please call the clinic.'
  } else note = 'Online changes are not working right now. Please call the clinic to move or cancel.'
  return { move, cancel, note }
}
