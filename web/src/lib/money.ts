/** Money is always whole rupees. */
export function formatMoney(rupees: number): string {
  const amount = Math.abs(rupees).toLocaleString('en-US')
  return `${rupees < 0 ? '-' : ''}Rs ${amount}`
}

/** "Rs 15,000" or "15000" -> 15000. Null when it is not a whole amount. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/rs\.?|,|\s/gi, '')
  return /^\d+$/.test(clean) ? Number(clean) : null
}
