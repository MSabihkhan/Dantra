import type { WorkingHours } from '@/api/clinic'
import type { Visit } from '@/api/schedule'
import { type DateText, minutesBetween, weekdayOf } from '@/lib/datetime'

/** Minutes since midnight of `day`. Can pass 1440 for a visit after midnight. */
export const minuteOf = (day: DateText, at: string): number => minutesBetween(`${day} 00:00`, at)

const clockMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))

/** First and last minute the day grid must show, on full hours. */
export function gridRange(day: DateText, visits: Visit[], hours: WorkingHours[], branchId: number): [number, number] {
  const shifts = hours
    .filter(
      (h) =>
        h.branch_id === branchId &&
        h.weekday === weekdayOf(day) &&
        h.valid_from <= day &&
        (!h.valid_to || h.valid_to >= day),
    )
    .map((h) => {
      const start = clockMinutes(h.start_time)
      const end = clockMinutes(h.end_time)
      return [start, end <= start ? end + 1440 : end] // evening clinics can close after midnight
    })
  const spans = [...shifts, ...visits.map((v) => [minuteOf(day, v.starts_at), minuteOf(day, v.ends_at)])]
  if (spans.length === 0) return [9 * 60, 18 * 60]
  return [
    Math.floor(Math.min(...spans.map(([start]) => start)) / 60) * 60,
    Math.ceil(Math.max(...spans.map(([, end]) => end)) / 60) * 60,
  ]
}

export interface Placed {
  visit: Visit
  lane: number
  lanes: number
}
/**
 * Side-by-side lanes for visits that overlap on one chair. Real ones never do,
 * but a no-show keeps its place while its time is booked again.
 */
export function placeInLanes(visits: Visit[]): Placed[] {
  const result: Placed[] = []
  let group: Placed[] = []
  let laneEnds: string[] = []
  const closeGroup = () => {
    for (const item of group) item.lanes = laneEnds.length
    result.push(...group)
    group = []
    laneEnds = []
  }
  for (const visit of [...visits].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    if (laneEnds.every((end) => end <= visit.starts_at)) closeGroup()
    let lane = laneEnds.findIndex((end) => end <= visit.starts_at)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = visit.ends_at
    group.push({ visit, lane, lanes: 1 })
  }
  closeGroup()
  return result
}
