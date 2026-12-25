import { expect, it } from 'vitest'
import { formatMoney, parseMoney } from './money'
import { formatPhone, whatsAppLink } from './phone'

it('writes and reads rupees', () => {
  expect(formatMoney(15000)).toBe('Rs 15,000')
  expect(formatMoney(-500)).toBe('-Rs 500')
  expect(parseMoney('Rs 15,000')).toBe(15000)
  expect(parseMoney('12.5')).toBeNull()
  expect(parseMoney('')).toBeNull()
})

it('writes phone numbers for people and for WhatsApp', () => {
  expect(formatPhone('+923001234567')).toBe('0300 1234567')
  expect(formatPhone('+442071234567')).toBe('+442071234567')
  expect(whatsAppLink('+923001234567')).toBe('https://wa.me/923001234567')
  expect(whatsAppLink('0300 1234567', 'a & b')).toBe('https://wa.me/923001234567?text=a%20%26%20b')
})
