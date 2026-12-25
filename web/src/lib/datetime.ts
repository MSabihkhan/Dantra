/**
 * Dates and times come from the API as Pakistan wall-clock text:
 * "2026-01-04 17:30" and "2026-01-04". We keep them as text and never let the
 * browser's own timezone touch them. Arithmetic runs in UTC only because UTC
 * has no clock changes.
 */
export type DateText = string // "YYYY-MM-DD"
export type DateTimeText = string // "YYYY-MM-DD HH:MM"

const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000 // no daylight saving
const DAY_MS = 86_400_000
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function toMs(text: string): number {
  const [y, mo, d] = text.slice(0, 10).split('-').map(Number)
  const [h = 0, mi = 0] = text.length > 10 ? text.slice(11, 16).split(':').map(Number) : []
  return Date.UTC(y, mo - 1, d, h, mi)
}
const fromMs = (ms: number): DateTimeText => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')

/** The time in Karachi right now. */
export const nowText = (): DateTimeText => fromMs(Date.now() + PAKISTAN_OFFSET_MS)
/** The date in Karachi right now. */
export const todayText = (): DateText => nowText().slice(0, 10)

export const dateOf = (at: DateTimeText): DateText => at.slice(0, 10)
/** "17:30", the value of an <input type="time">. */
export const clockOf = (at: DateTimeText): string => at.slice(11, 16)
export const joinDateTime = (day: DateText, clock: string): DateTimeText => `${day} ${clock}`

export const addDays = (day: DateText, n: number): DateText => fromMs(toMs(day) + n * DAY_MS).slice(0, 10)
export const addMinutes = (at: DateTimeText, n: number): DateTimeText => fromMs(toMs(at) + n * 60_000)
export const minutesBetween = (from: string, to: string): number => (toMs(to) - toMs(from)) / 60_000
export const daysBetween = (from: string, to: string): number =>
  Math.round((toMs(to.slice(0, 10)) - toMs(from.slice(0, 10))) / DAY_MS)

/** 1 = Monday ... 7 = Sunday, as the API counts. */
export const weekdayOf = (day: DateText): number => new Date(toMs(day)).getUTCDay() || 7

/** "17:30" or a full date-time -> "5:30 PM" */
export function formatTime(value: string): string {
  const clock = value.length > 5 ? clockOf(value) : value
  const [h, m] = clock.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** "Mon 4 Jan"; adds the year when it is not this year. */
export function formatDay(value: string): string {
  const d = new Date(toMs(value.slice(0, 10)))
  const base = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  const year = value.slice(0, 4)
  return year === todayText().slice(0, 4) ? base : `${base} ${year}`
}

/** "Today", "Tomorrow", "Yesterday" or "Mon 4 Jan". */
export function formatDayNear(value: string): string {
  const diff = daysBetween(todayText(), value)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return formatDay(value)
}

export const formatDayTime = (at: DateTimeText): string => `${formatDayNear(at)}, ${formatTime(at)}`
export const formatTimeRange = (from: DateTimeText, to: DateTimeText): string => `${formatTime(from)} to ${formatTime(to)}`

/** 90 -> "1 h 30 min" */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ')
}

/** Age in whole years from a date of birth. */
export function ageFrom(dob: DateText): number {
  const today = todayText()
  const years = Number(today.slice(0, 4)) - Number(dob.slice(0, 4))
  return today.slice(5) < dob.slice(5, 10) ? years - 1 : years
}
