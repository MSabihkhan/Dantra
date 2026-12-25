import { describe, expect, it } from 'vitest'
import type { PortalHome, PortalVisit } from '@/api/portal'
import { longDay, visitName, visitOptions } from './words'

const NOW = '2027-01-04 12:00'
const visit = (change: Partial<PortalVisit> = {}): PortalVisit => ({
  id: 1, kind: 'treatment', starts_at: '2027-01-06 17:30', ends_at: '2027-01-06 18:15', status: 'booked',
  dentist: 'Dr Sadia Karim', branch: 'Johar Town', treatments: ['Root canal'],
  can_move: true, can_cancel: true, change_deadline: '2027-01-05 17:30', ...change,
})
const rules = (change: Partial<PortalHome['settings']> = {}): PortalHome['settings'] => ({
  move_mode: 'self', cancel_mode: 'self', change_cutoff_hours: 24, ...change,
})
const no = { can_move: false, can_cancel: false }

describe('visitOptions', () => {
  it('shows the deadline while changes are allowed', () => {
    const options = visitOptions(visit(), rules(), NOW)
    expect(options).toMatchObject({ move: true, cancel: true })
    expect(options.note).toContain('until Tuesday 5 January')
  })
  it('says to call for the part that is off', () => {
    const options = visitOptions(visit({ can_cancel: false }), rules({ cancel_mode: 'off' }), NOW)
    expect(options).toMatchObject({ move: true, cancel: false })
    expect(options.note).toContain('To cancel, please call')
  })
  it('explains why nothing can be changed', () => {
    expect(visitOptions(visit(no), rules({ move_mode: 'off', cancel_mode: 'off' }), NOW).note).toContain('please call the clinic')
    expect(visitOptions(visit(no), rules(), '2027-01-05 18:00').note).toContain('too late')
    expect(visitOptions(visit(no), rules(), NOW).note).toContain('not working right now')
  })
  it('allows one request at a time, but still what the patient can do alone', () => {
    const waiting = visit({ request: { id: 7, kind: 'move', wanted_start: '2027-01-08 10:00' } })
    expect(visitOptions(waiting, rules({ move_mode: 'request', cancel_mode: 'request' }), NOW)).toEqual({ move: false, cancel: false, note: null })
    expect(visitOptions(waiting, rules({ move_mode: 'request' }), NOW)).toMatchObject({ move: false, cancel: true })
  })
  it('has no buttons once the patient is at the clinic', () => {
    expect(visitOptions(visit({ ...no, status: 'arrived' }), rules(), NOW)).toEqual({ move: false, cancel: false, note: null })
  })
})

it('names days and visits in full', () => {
  expect(longDay('2030-03-04 09:00')).toBe('Monday 4 March 2030')
  expect(visitName(visit({ treatments: ['Filling', 'Filling', 'Scaling'] }))).toBe('Filling, Scaling')
  expect(visitName(visit({ kind: 'checkup', treatments: [] }))).toBe('Checkup')
})
