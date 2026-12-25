// No 0/o, 1/l/i: it is often read out over the phone.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'

/** Like "k7mp-x3wd-9hqr". Only for the first sign in; the person then chooses their own. */
export function makePassword(): string {
  const random = crypto.getRandomValues(new Uint32Array(12))
  const text = Array.from(random, (n) => LETTERS[n % LETTERS.length]).join('')
  return text.match(/.{4}/g)!.join('-')
}

/** "Dr Ahmed Khan" -> "ahmed.khan", as a starting point. */
export const usernameFrom = (fullName: string): string =>
  fullName
    .toLowerCase()
    .replace(/^(dr|mr|mrs|ms|miss)\.?\s+/, '')
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('.')
