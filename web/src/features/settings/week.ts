import type { WorkingHours, WorkingHoursInput } from '@/api/clinic'
import { formatTime } from '@/lib/datetime'

export interface Shift { start: string; end: string }
/** Seven days, Monday first. A day off has no shifts; a break is the gap between two. */
export type Week = Shift[][]

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const DAY = 24 * 60
const NEW_DAY: Shift[] = [{ start: '10:00', end: '20:00' }]

const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))
const toClock = (minutes: number) =>
  `${String(Math.floor((minutes % DAY) / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
/** An end before the start means the shift runs past midnight. */
const lengthOf = ({ start, end }: Shift) => (toMinutes(end) - toMinutes(start) + DAY) % DAY

export const endsNextDay = ({ start, end }: Shift): boolean => end < start && end !== '00:00'

/** The timetable that is used on `day`. */
export function weekOn(rows: WorkingHours[], day: string): Week {
  const week: Week = DAY_NAMES.map(() => [])
  for (const row of rows) {
    if (row.valid_from <= day && (!row.valid_to || row.valid_to >= day)) {
      week[row.weekday - 1].push({ start: row.start_time, end: row.end_time })
    }
  }
  return week.map((shifts) => shifts.sort((a, b) => a.start.localeCompare(b.start)))
}

/** Start dates of timetables that begin after `day`. Saving from `day` replaces them. */
export const laterStarts = (rows: WorkingHours[], day: string): string[] =>
  [...new Set(rows.map((row) => row.valid_from))].filter((from) => from > day).sort()

export const toHours = (week: Week): WorkingHoursInput['hours'] =>
  week.flatMap((shifts, i) => shifts.map(({ start, end }) => ({ weekday: i + 1, start_time: start, end_time: end })))

export function describeDay(shifts: Shift[]): string {
  if (shifts.length === 0) return 'Day off'
  return shifts.map((s) => `${formatTime(s.start)} to ${formatTime(s.end)}${endsNextDay(s) ? ' next day' : ''}`).join(', ')
}

/** Puts an hour's break in the middle of the longest shift. Null when every shift is too short. */
export function addBreak(shifts: Shift[]): Shift[] | null {
  const longest = shifts.reduce((best, shift) => (lengthOf(shift) > lengthOf(best) ? shift : best))
  const length = lengthOf(longest)
  if (length < 3 * 60) return null
  const start = toMinutes(longest.start)
  const breakStart = start + Math.round((length - 60) / 2 / 30) * 30
  return shifts.flatMap((shift) =>
    shift === longest
      ? [
          { start: shift.start, end: toClock(breakStart) },
          { start: toClock(breakStart + 60), end: shift.end },
        ]
      : [shift],
  )
}

/** Hours for a day that is switched on: like the nearest working day before it. */
export function hoursForNewDay(week: Week, day: number): Shift[] {
  for (let back = 1; back < 7; back++) {
    const shifts = week[(day - back + 7) % 7]
    if (shifts.length > 0) return shifts
  }
  return NEW_DAY
}

/** Day number (0 = Monday) and what is wrong, or null. The server does not check overlaps. */
export function weekProblem(week: Week): { day: number; message: string } | null {
  const blocks = week.flatMap((shifts, day) =>
    shifts.map((shift) => ({ day, shift, from: day * DAY + toMinutes(shift.start || '00:00') })),
  )
  for (const { day, shift } of blocks) {
    if (!shift.start || !shift.end) return { day, message: 'Choose both times.' }
    if (shift.start === shift.end) return { day, message: 'Start and end are the same time.' }
  }
  blocks.sort((a, b) => a.from - b.from)
  for (const [i, block] of blocks.entries()) {
    const isLast = i === blocks.length - 1
    const next = blocks[isLast ? 0 : i + 1]
    if (block === next) break
    // After Sunday comes Monday again.
    if (block.from + lengthOf(block.shift) > next.from + (isLast ? 7 * DAY : 0)) {
      return { day: next.day, message: `Two working times overlap on ${DAY_NAMES[next.day]}.` }
    }
  }
  return null
}
