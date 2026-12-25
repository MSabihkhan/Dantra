import { expect, it } from 'vitest'
import type { WorkingHours } from '@/api/clinic'
import { describeRange, wholeDays } from './day-off'
import { makePassword, usernameFrom } from './passwords'
import { addBreak, describeDay, laterStarts, type Week, weekOn, weekProblem } from './week'

const row = (weekday: number, start_time: string, end_time: string, valid_from = '2026-01-01', valid_to: string | null = null): WorkingHours => ({
  id: 1, dentist_id: 1, branch_id: 1, weekday, start_time, end_time, valid_from, valid_to,
})
const week = (days: Record<number, [string, string][]>): Week =>
  Array.from({ length: 7 }, (_, i) => (days[i] ?? []).map(([start, end]) => ({ start, end })))

it('picks the timetable of the day', () => {
  const rows = [row(1, '10:00', '20:00', '2026-01-01', '2026-02-09'), row(1, '12:00', '16:00', '2026-02-10')]
  expect(weekOn(rows, '2026-02-09')[0]).toEqual([{ start: '10:00', end: '20:00' }])
  expect(weekOn(rows, '2026-02-10')[0]).toEqual([{ start: '12:00', end: '16:00' }])
  expect(laterStarts(rows, '2026-01-05')).toEqual(['2026-02-10'])
})

it('adds a break in the middle, also past midnight', () => {
  expect(addBreak([{ start: '10:00', end: '20:00' }])).toEqual([{ start: '10:00', end: '14:30' }, { start: '15:30', end: '20:00' }])
  expect(addBreak([{ start: '20:00', end: '02:00' }])).toEqual([{ start: '20:00', end: '22:30' }, { start: '23:30', end: '02:00' }])
  expect(addBreak([{ start: '10:00', end: '12:00' }])).toBeNull()
  expect(describeDay([{ start: '18:00', end: '02:00' }])).toBe('6:00 PM to 2:00 AM next day')
})

it('finds overlapping times', () => {
  expect(weekProblem(week({ 0: [['10:00', '13:00'], ['13:00', '20:00']] }))).toBeNull()
  expect(weekProblem(week({ 0: [['10:00', '14:00'], ['13:00', '20:00']] }))?.day).toBe(0)
  expect(weekProblem(week({ 0: [['18:00', '02:00']], 1: [['01:00', '05:00']] }))?.day).toBe(1)
  expect(weekProblem(week({ 6: [['18:00', '02:00']], 0: [['01:00', '05:00']] }))?.day).toBe(0)
  expect(weekProblem(week({ 6: [['18:00', '02:00']], 0: [['10:00', '20:00']] }))).toBeNull()
  expect(weekProblem(week({ 2: [['10:00', '10:00']] }))?.day).toBe(2)
  expect(weekProblem(week({ 2: [['18:00', '02:00']] }))).toBeNull()
})

it('keeps a night shift with the day it starts on', () => {
  expect(wholeDays([row(1, '10:00', '20:00')], '2026-01-05', '2026-01-06')).toEqual({ starts_at: '2026-01-05 00:00', ends_at: '2026-01-07 00:00' })
  // Every Monday (the 5th) runs until 2 AM on Tuesday.
  expect(wholeDays([row(1, '18:00', '02:00')], '2026-01-05', '2026-01-05')).toEqual({ starts_at: '2026-01-05 00:00', ends_at: '2026-01-06 02:00' })
  expect(wholeDays([row(1, '18:00', '02:00')], '2026-01-06', '2026-01-06').starts_at).toBe('2026-01-06 02:00')
  expect(describeRange({ starts_at: '2025-01-05 00:00', ends_at: '2025-01-08 00:00' })).toBe('Sun 5 Jan 2025 to Tue 7 Jan 2025')
})

it('makes passwords and usernames the server accepts', () => {
  expect(makePassword()).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
  expect(makePassword()).not.toBe(makePassword())
  expect(usernameFrom('Dr. Ayesha  Siddiqui Khan')).toBe('ayesha.siddiqui')
})
