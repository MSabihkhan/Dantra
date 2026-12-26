import { expect, it } from 'vitest'
import type { VisitStatus } from '@/api/schedule'
import { visitMessage } from './visit-text'

const NOW = '2026-12-25 12:00'
const text = (status: VisitStatus, starts_at: string) => visitMessage({ patient: 'Ali Raza', starts_at, status }, 'Smile Clinic', NOW)

it('writes a WhatsApp message that fits the visit', () => {
  const later = '2026-12-26 15:00'
  const before = '2026-12-25 10:00'
  expect(text('booked', later)).toContain('Please reply to confirm')
  expect(text('confirmed', later)).toContain('See you then')
  expect(text('booked', before)).not.toContain('reminder')
  expect(text('arrived', before)).toContain('this is about your visit')
  expect(text('no_show', before)).toContain('we missed you')
  expect(text('cancelled', later)).toContain('is cancelled')
  expect(text('completed', before)).toContain('thank you for visiting Smile Clinic')
  for (const status of ['booked', 'cancelled'] as const) expect(text(status, later)).toMatch(/^Assalam o Alaikum Ali, /)
})
