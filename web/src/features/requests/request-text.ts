import type { ChangeRequest, Visit } from '@/api/schedule'
import { formatDay, formatTime } from '@/lib/datetime'

export interface Answer {
  kind: 'moved' | 'cancelled' | 'declined'
  visit: Visit
  reply?: string
}

const when = (visit: Visit) => `${formatDay(visit.starts_at)} at ${formatTime(visit.starts_at)}`

/** What staff see after answering. */
export function answerTitle({ kind, visit }: Answer): string {
  if (kind === 'moved') return `${visit.patient} moved to ${when(visit)}`
  if (kind === 'cancelled') return `Visit of ${visit.patient} cancelled`
  return `${visit.patient} keeps the visit on ${when(visit)}`
}

/** Ready for WhatsApp, because the clinic system does not tell patients by itself yet. */
export function answerMessage({ kind, visit, reply }: Answer, clinic: string): string {
  const greeting = `Assalam o Alaikum ${visit.patient.split(' ')[0]},`
  const extra = reply ? ` ${reply}` : ''
  if (kind === 'moved') return `${greeting} your visit at ${clinic} is now on ${when(visit)} with ${visit.dentist}.${extra}`
  if (kind === 'cancelled') return `${greeting} your visit at ${clinic} on ${when(visit)} is cancelled as you asked.${extra}`
  return `${greeting} we could not change your visit at ${clinic}. It is still on ${when(visit)}.${extra}`
}

export const wantedText = (request: ChangeRequest): string => (request.kind === 'cancel' ? 'Wants to cancel' : 'Wants to move')
