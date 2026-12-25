/** "+923001234567" -> "0300 1234567". Other numbers are shown as they are. */
export function formatPhone(phone: string): string {
  const m = /^\+92(\d{3})(\d{7})$/.exec(phone)
  return m ? `0${m[1]} ${m[2]}` : phone
}

/** Digits with the country code, as wa.me needs them. */
export function whatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) return digits.slice(2)
  return digits.startsWith('0') ? `92${digits.slice(1)}` : digits
}

export function whatsAppLink(phone: string, text?: string): string {
  return `https://wa.me/${whatsAppNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
