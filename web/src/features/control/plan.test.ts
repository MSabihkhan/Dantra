import { describe, expect, it } from 'vitest'
import type { ClinicRow } from '@/api/control'
import { addMonths, endsSoon, matches, pausedPlan, sortClinics, startOfNext } from './plan'

const TODAY = '2027-01-10'
const clinic = (id: number, more: Partial<ClinicRow> = {}): ClinicRow => ({
  id, name: `Clinic ${id}`, created_at: '2027-01-01 10:00', tier: 'basic', paid_until: null, grace_days: 7, status: 'active', ...more,
})

describe('plans', () => {
  it('adds months without skipping short ones', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2027-12-15', 1)).toBe('2028-01-15')
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28')
  })
  it('extends from the end when paid early, from today when late', () => {
    expect(startOfNext('2027-01-20', TODAY)).toBe('2027-01-20')
    expect(startOfNext('2027-01-02', TODAY)).toBe(TODAY)
    expect(startOfNext(null, TODAY)).toBe(TODAY)
  })
  it('pauses from yesterday', () => {
    expect(pausedPlan('basic', '2027-03-01')).toEqual({ tier: 'basic', paid_until: '2027-02-28', grace_days: 0 })
  })
  it('puts the clinics to call first', () => {
    const ended = clinic(1, { status: 'read_only', paid_until: '2026-12-01' })
    const fine = clinic(2)
    const soon = clinic(3, { paid_until: '2027-01-17' })
    const later = clinic(4, { paid_until: '2027-01-18' })
    const grace = clinic(5, { status: 'grace', paid_until: '2027-01-09' })
    expect([endsSoon(soon, TODAY), endsSoon(later, TODAY)]).toEqual([true, false])
    expect(sortClinics([ended, fine, soon, later, grace], TODAY).map((c) => c.id)).toEqual([5, 3, 4, 2, 1])
  })
  it('finds a clinic by name, owner or phone', () => {
    const c = clinic(1, { owner: 'Dr Sana', phone: '+923001234567' })
    expect(['clinic', 'SANA', '0300 1234', ''].map((t) => matches(c, t))).toEqual([true, true, true, true])
    expect(['ahmed', '0321'].map((t) => matches(c, t))).toEqual([false, false])
  })
})
