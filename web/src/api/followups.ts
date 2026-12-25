import { useQuery } from '@tanstack/react-query'
import { http } from './client'
import { useApiMutation } from './hooks'

export type FollowupReason = 'follow_up' | 'recall' | 'dues'
export const FOLLOWUP_REASONS: Record<FollowupReason, string> = {
  follow_up: 'Follow-up',
  recall: 'Regular checkup',
  dues: 'Payment due',
}
export interface Followup {
  id: number
  reason: FollowupReason
  due_on: string
  patient_id: number
  full_name: string
  phone: string
  procedure?: string | null
}
export interface FollowupInput { patient_id: number; job_id?: number | null; due_on: string; reason: FollowupReason }

export const followupsApi = {
  due: (day?: string) => http.get<Followup[]>('/followups/due', { day }),
  create: (body: FollowupInput) => http.post<{ id: number }>('/followups', body),
  queueDues: () => http.post<{ created: number }>('/followups/queue-dues'),
  close: ({ id, ...body }: { id: number; status: 'done' | 'cancelled'; outcome?: string | null }) =>
    http.post<void>(`/followups/${id}/close`, body),
}

export const followupKeys = { due: (day?: string) => ['followups', day ?? 'today'] as const }

export const useDueFollowups = (day?: string) =>
  useQuery({ queryKey: followupKeys.due(day), queryFn: () => followupsApi.due(day) })

export const useCreateFollowup = () => useApiMutation(followupsApi.create)
/** Owners and receptionists only. */
export const useQueueDues = () => useApiMutation(followupsApi.queueDues)
export const useCloseFollowup = () => useApiMutation(followupsApi.close)
