import type { Visit } from '@/api/schedule'
import { formatDay, formatTime } from '@/lib/datetime'

/** "Checkup: tooth pain" or "Filling 36, Scaling" */
export function visitReason(visit: Pick<Visit, 'kind' | 'complaint' | 'jobs'>): string {
  if (visit.kind === 'checkup') return visit.complaint ? `Checkup: ${visit.complaint}` : 'Checkup'
  return visit.jobs.map((job) => [job.procedure, job.tooth].filter(Boolean).join(' ')).join(', ') || 'Treatment'
}

interface MessageInput {
  name: string
  clinic: string
  startsAt: string
  dentist?: string
}
const greet = (name: string) => `Assalam o Alaikum ${name.split(' ')[0]},`
const when = (at: string) => `${formatDay(at)} at ${formatTime(at)}`

export const bookedMessage = ({ name, clinic, startsAt, dentist }: MessageInput) =>
  `${greet(name)} your visit at ${clinic} is booked for ${when(startsAt)}${dentist ? ` with ${dentist}` : ''}. Please call us if you need to change it.`

export const reminderMessage = ({ name, clinic, startsAt }: MessageInput) =>
  `${greet(name)} this is a reminder of your visit at ${clinic} on ${when(startsAt)}. Please reply to confirm.`
