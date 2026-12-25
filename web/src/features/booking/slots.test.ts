import { expect, it } from 'vitest'
import type { Slot } from '@/api/schedule'
import { addMinutes } from '@/lib/datetime'
import { SLOT_LIMIT, slotsToShow } from './slots'

const quarterHours = (start: string, count: number): Slot[] =>
  Array.from({ length: count }, (_, i) => {
    const starts_at = addMinutes(start, i * 15)
    return { starts_at, ends_at: addMinutes(starts_at, 30), chair_id: 1 }
  })

it('shows half hours on an open day and every time on a nearly full one', () => {
  const { shown } = slotsToShow([...quarterHours('2026-01-05 09:00', 12), ...quarterHours('2026-01-06 09:15', 2)])
  expect(shown.map((s) => s.starts_at.slice(8))).toEqual([
    '05 09:00', '05 09:30', '05 10:00', '05 10:30', '05 11:00', '05 11:30', '06 09:15', '06 09:30',
  ])
})

it('leaves out a last day that the limit may have cut short', () => {
  const slots = [...quarterHours('2026-01-05 09:00', 60), ...quarterHours('2026-01-06 09:00', 40)]
  expect(slots).toHaveLength(SLOT_LIMIT)
  expect(slotsToShow(slots).lastDay).toBe('2026-01-05')
})

it('has no last day when nothing is free', () => {
  expect(slotsToShow([])).toEqual({ shown: [], lastDay: null })
})
