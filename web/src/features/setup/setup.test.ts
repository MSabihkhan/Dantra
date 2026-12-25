import { expect, it } from 'vitest'
import { nextStep, readPrices } from './setup'

it('finds the first thing that is missing', () => {
  const all = { chairs: 2, dentists: 1, hours: 6, procedures: 3 }
  expect(nextStep({ ...all, chairs: 0, hours: 0 })).toBe('clinic')
  expect(nextStep({ ...all, dentists: 0, hours: 0 })).toBe('team')
  expect(nextStep({ ...all, hours: 0 })).toBe('hours')
  expect(nextStep({ ...all, procedures: 0 })).toBe('prices')
  expect(nextStep(all)).toBe('done')
})

it('adds only treatments with a price, and never twice', () => {
  const { add, wrong } = readPrices({ Filling: 'Rs 6,000', Crown: ' ', 'Root canal': '15000', Denture: 'ask' }, [{ name: 'root canal' }])
  expect(add).toEqual([{ name: 'Filling', default_sessions: 1, default_minutes: 45, default_price: 6000, follow_up_days: null, active: true }])
  expect(wrong).toEqual(['Denture'])
})
