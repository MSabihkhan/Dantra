import { expect, it } from 'vitest'
import { parseWork, TEETH } from './teeth'

it('lists every tooth once, from the back on one side to the back on the other', () => {
  const adult = TEETH.adult.flatMap((q) => q.teeth)
  const child = TEETH.child.flatMap((q) => q.teeth)
  expect(new Set(adult).size).toBe(32)
  expect(new Set(child).size).toBe(20)
  expect([...adult, ...child].every((t) => /^([1-4][1-8]|[5-8][1-5])$/.test(t))).toBe(true)
  expect(adult.slice(0, 16)).toEqual([
    '18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28',
  ])
})

it('reads the work on a tooth and drops cancelled work', () => {
  expect(parseWork('Root canal (open), Filling, white (done), Crown (cancelled)')).toEqual([
    { name: 'Root canal', status: 'open' },
    { name: 'Filling, white', status: 'done' },
  ])
  expect(parseWork(null)).toEqual([])
})
