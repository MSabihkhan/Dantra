import { expect, it } from 'vitest'
import { fillMonths, monthName, noShowPercent, periodDays, sortStops } from './report-text'

it('fills quiet months, newest first', () => {
  const rows = [{ month: '2025-11', income: 5, expense: 1, profit: 4 }]
  expect(fillMonths(rows, '2026-02').map((r) => r.month)).toEqual(['2026-02', '2026-01', '2025-12', '2025-11'])
  expect(fillMonths(rows, '2026-02')[3].profit).toBe(4)
  expect(fillMonths([], '2026-02')).toHaveLength(1)
  expect(monthName('2026-02')).toBe('February 2026')
})

it('counts days with both ends', () => {
  expect(periodDays('week', '2026-03-02')).toEqual({ from: '2026-02-24', to: '2026-03-02' })
  expect(periodDays('this_month', '2026-03-02').from).toBe('2026-03-01')
})

it('separates double-bookings from other stops', () => {
  const { double, other } = sortStops([{ code: 'outside_hours', count: 3 }, { code: 'chair_clash', count: 2 }, { code: 'new_rule', count: 1 }])
  expect(double.map((s) => s.code)).toEqual(['chair_clash'])
  expect(other.map((s) => s.label)).toEqual(["Outside the dentist's working hours", 'Another booking rule'])
  expect(noShowPercent({ completed: 9, no_shows: 1 })).toBe(10)
  expect(noShowPercent({ completed: 0, no_shows: 0 })).toBeNull()
})
