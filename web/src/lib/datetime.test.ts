import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays, addMinutes, ageFrom, daysBetween, formatDay, formatDayNear, formatDayTime, formatMinutes,
  formatTime, minutesBetween, nowText, todayText, weekdayOf,
} from './datetime'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-03T20:30:00Z')) // already 1:30 AM on the 4th in Karachi
})
afterEach(() => vi.useRealTimers())

describe('date and time', () => {
  it('uses the date in Karachi, not the browser date', () => {
    expect(nowText()).toBe('2026-01-04 01:30')
    expect(todayText()).toBe('2026-01-04')
  })
  it('shows 12-hour times', () => {
    expect(formatTime('2026-01-04 17:30')).toBe('5:30 PM')
    expect(formatTime('00:05')).toBe('12:05 AM')
    expect(formatTime('12:00')).toBe('12:00 PM')
  })
  it('names days', () => {
    expect(formatDay('2026-01-05')).toBe('Mon 5 Jan')
    expect(formatDay('2027-01-04')).toBe('Mon 4 Jan 2027')
    expect(formatDayNear('2026-01-04 09:00')).toBe('Today')
    expect(formatDayNear('2026-01-03')).toBe('Yesterday')
    expect(formatDayTime('2026-01-05 09:15')).toBe('Tomorrow, 9:15 AM')
  })
  it('adds across month, year and midnight', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addMinutes('2026-01-04 23:45', 30)).toBe('2026-01-05 00:15')
    expect(minutesBetween('2026-01-04 23:30', '2026-01-05 00:15')).toBe(45)
    expect(daysBetween('2026-01-04 23:59', '2026-01-05 00:00')).toBe(1)
  })
  it('counts weekdays from Monday', () => {
    expect(weekdayOf('2026-01-05')).toBe(1)
    expect(weekdayOf('2026-01-04')).toBe(7)
  })
  it('shows lengths and ages', () => {
    expect(formatMinutes(45)).toBe('45 min')
    expect(formatMinutes(60)).toBe('1 h')
    expect(formatMinutes(90)).toBe('1 h 30 min')
    expect(ageFrom('1990-01-05')).toBe(35)
    expect(ageFrom('1990-01-04')).toBe(36)
  })
})
