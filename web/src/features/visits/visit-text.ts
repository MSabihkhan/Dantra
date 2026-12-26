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

export const aboutMessage = ({ name, clinic, startsAt }: MessageInput) => `${greet(name)} this is about your visit at ${clinic} on ${when(startsAt)}.`

/** For the WhatsApp button on a visit. What fits depends on where the visit stands. */
export function visitMessage(visit: Pick<Visit, 'patient' | 'starts_at' | 'status'>, clinic: string, now: string): string {
  const input = { name: visit.patient, clinic, startsAt: visit.starts_at }
  const about = `your visit at ${clinic} on ${when(visit.starts_at)}`
  const ahead = visit.starts_at > now
  if (visit.status === 'booked' && ahead) return reminderMessage(input)
  if (visit.status === 'confirmed' && ahead) return `${greet(visit.patient)} this is a reminder of ${about}. See you then.`
  if (visit.status === 'no_show') return `${greet(visit.patient)} we missed you for ${about}. Which other day suits you?`
  if (visit.status === 'cancelled') return `${greet(visit.patient)} ${about} is cancelled. Please reply if you want a new time.`
  if (visit.status === 'completed') return `${greet(visit.patient)} thank you for visiting ${clinic}. Please message us if you have any question.`
  return aboutMessage(input)
}
