import { expect, it } from 'vitest'
import { drawerResult, readAmounts } from './amounts'

const open = [
  { job_id: 1, balance: 5000 },
  { job_id: 2, balance: 800 },
  { job_id: 3, balance: 100 },
]

it('turns typed amounts into payment lines', () => {
  expect(readAmounts(open, { 1: '5,000', 2: '', 3: '0' })).toEqual({
    lines: [{ job_id: 1, amount: 5000 }],
    total: 5000,
    errors: {},
  })
})

it('points at the amounts that cannot be paid', () => {
  const { errors, total } = readAmounts(open, { 1: '12.5', 2: '801', 3: '100' })
  expect(Object.keys(errors)).toEqual(['1', '2'])
  expect(total).toBe(100)
})

it('says plainly if the drawer is right', () => {
  expect(drawerResult(0).ok).toBe(true)
  expect(drawerResult(-200).label).toContain('short')
  expect(drawerResult(200).label).toContain('Too much')
})
