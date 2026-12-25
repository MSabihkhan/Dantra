import type { FollowupReason } from '@/api/followups'

/** A short message, ready to send. It never names the treatment or the amount: families share phones. */
export function followupMessage(reason: FollowupReason, name: string, clinic: string): string {
  const greeting = `Assalam o Alaikum ${name.split(' ')[0]}, this is ${clinic}.`
  if (reason === 'follow_up') return `${greeting} How are you feeling after your treatment? Please reply or call us to book your follow-up visit.`
  if (reason === 'recall') return `${greeting} It is time for your regular dental checkup. Which day suits you?`
  return `${greeting} You have an unpaid balance with us. Please call or visit us to settle it. Thank you.`
}

export const NO_ANSWER = 'No answer'
/** The usual endings of a call, one tap each. */
export const OUTCOMES: Record<FollowupReason, string[]> = {
  follow_up: ['Feeling well', 'Has pain', 'Visit booked', 'Will call back', NO_ANSWER],
  recall: ['Visit booked', 'Will call back', 'Not now', NO_ANSWER],
  dues: ['Will pay this week', 'Already paid', 'Asked for more time', NO_ANSWER],
}

/** When to call again, in days from today. 0 = no. */
export const CALL_AGAIN = [
  { days: 0, label: 'No' },
  { days: 1, label: 'Tomorrow' },
  { days: 7, label: 'In a week' },
  { days: 30, label: 'In a month' },
]
