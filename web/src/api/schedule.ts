import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { http } from './client'
import { useApiMutation } from './hooks'

export type VisitKind = 'checkup' | 'treatment'
export type VisitStatus = 'booked' | 'confirmed' | 'arrived' | 'completed' | 'no_show' | 'cancelled'

export interface Visit {
  id: number
  branch_id: number
  patient_id: number
  patient: string
  phone: string
  medical_alerts?: string | null
  dentist_id: number
  dentist: string
  chair_id: number
  chair: string
  kind: VisitKind
  complaint?: string | null
  starts_at: string
  ends_at: string
  status: VisitStatus
  jobs: { id: number; procedure: string; tooth?: string | null }[]
  override_reason?: string | null
  cancel_reason?: string | null
  /** Always null for receptionists. */
  notes?: string | null
}
export interface Slot { starts_at: string; ends_at: string; chair_id: number }
export interface SlotQuery {
  branch_id: number
  dentist_id: number
  day: string
  /** How many more days after `day`, 0 to 30. */
  days: number
  minutes: number
  /** At most 100. */
  limit: number
}
export interface SlotProblem {
  problem: 'dentist_busy' | 'chair_busy' | 'patient_busy' | 'time_off'
  visit_id?: number | null
  starts_at: string
  ends_at: string
}
export interface SlotCheck {
  branch_id: number
  patient_id: number
  dentist_id: number
  chair_id: number
  starts_at: string
  ends_at: string
  ignore_visit_id?: number
}
export interface VisitInput {
  branch_id: number
  patient_id: number
  dentist_id: number
  chair_id: number
  kind: VisitKind
  starts_at: string
  ends_at: string
  source: 'phone' | 'walk_in'
  complaint?: string
  job_ids?: number[]
  override_reason?: string
}
export interface VisitTimeInput {
  id: number
  starts_at: string
  ends_at: string
  dentist_id: number
  chair_id: number
  override_reason?: string
}
export interface VisitContact { id: number; starts_at: string; full_name: string; phone: string }

/** A patient's request from the portal, waiting for staff. */
export interface ChangeRequest {
  id: number
  kind: 'move' | 'cancel'
  wanted_start?: string | null
  message?: string | null
  visit: Visit
}
export interface AcceptRequestInput {
  id: number
  /** Only for a move, and only when staff choose another time than the patient asked for. */
  starts_at?: string
  ends_at?: string
  chair_id?: number
  reply?: string
}

export const scheduleApi = {
  day: (branchId: number, day: string) => http.get<Visit[]>('/schedule/day', { branch_id: branchId, day }),
  freeSlots: (query: SlotQuery) => http.get<Slot[]>('/schedule/free-slots', { ...query }),
  check: (body: SlotCheck) => http.post<SlotProblem[]>('/schedule/check', body),
  book: (body: VisitInput) => http.post<Visit>('/visits', body),
  visit: (id: number) => http.get<Visit>(`/visits/${id}`),
  move: ({ id, ...body }: VisitTimeInput) => http.patch<Visit>(`/visits/${id}/time`, body),
  setStatus: ({ id, status }: { id: number; status: Exclude<VisitStatus, 'booked' | 'cancelled'> }) =>
    http.patch<Visit>(`/visits/${id}/status`, { status }),
  cancel: ({ id, reason }: { id: number; reason: string }) => http.post<Visit>(`/visits/${id}/cancel`, { reason }),
  saveNotes: ({ id, notes }: { id: number; notes: string }) => http.put<Visit>(`/visits/${id}/notes`, { notes }),
  addJob: ({ id, job_id }: { id: number; job_id: number }) => http.put<Visit>(`/visits/${id}/jobs/${job_id}`),
  removeJob: ({ id, job_id }: { id: number; job_id: number }) => http.delete<Visit>(`/visits/${id}/jobs/${job_id}`),
  unmarked: () => http.get<VisitContact[]>('/visits/unmarked'),
  changeRequests: () => http.get<ChangeRequest[]>('/change-requests'),
  acceptRequest: ({ id, ...body }: AcceptRequestInput) => http.post<Visit>(`/change-requests/${id}/accept`, body),
  declineRequest: ({ id, ...body }: { id: number; reply?: string }) =>
    http.post<void>(`/change-requests/${id}/decline`, body),
  reminders: (day: string) => http.get<VisitContact[]>('/visits/reminders', { day }),
}

export const scheduleKeys = {
  day: (branchId: number, day: string) => ['schedule', 'day', branchId, day] as const,
  freeSlots: (query: Partial<SlotQuery>) => ['schedule', 'free-slots', query] as const,
  visit: (id: number) => ['visits', id] as const,
  unmarked: ['visits', 'unmarked'] as const,
  changeRequests: ['change-requests'] as const,
  reminders: (day: string) => ['visits', 'reminders', day] as const,
}

/** Refreshes every minute, so two desks see each other's changes. */
export const useDaySchedule = (branchId: number, day: string) =>
  useQuery({
    queryKey: scheduleKeys.day(branchId, day),
    queryFn: () => scheduleApi.day(branchId, day),
    refetchInterval: 60_000,
  })
export const useFreeSlots = (query: SlotQuery, enabled = true) =>
  useQuery({
    queryKey: scheduleKeys.freeSlots(query),
    queryFn: () => scheduleApi.freeSlots(query),
    enabled,
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
export const useVisit = (id?: number) =>
  useQuery({ queryKey: scheduleKeys.visit(id!), queryFn: () => scheduleApi.visit(id!), enabled: id !== undefined })
export const useUnmarkedVisits = () => useQuery({ queryKey: scheduleKeys.unmarked, queryFn: scheduleApi.unmarked })
export const useReminders = (day: string) =>
  useQuery({ queryKey: scheduleKeys.reminders(day), queryFn: () => scheduleApi.reminders(day) })
export const useChangeRequests = () =>
  useQuery({ queryKey: scheduleKeys.changeRequests, queryFn: scheduleApi.changeRequests, refetchInterval: 60_000 })

export const useBookVisit = () => useApiMutation(scheduleApi.book)
export const useMoveVisit = () => useApiMutation(scheduleApi.move)
export const useSetVisitStatus = () => useApiMutation(scheduleApi.setStatus)
export const useCancelVisit = () => useApiMutation(scheduleApi.cancel)
export const useSaveNotes = () => useApiMutation(scheduleApi.saveNotes)
export const useAddVisitJob = () => useApiMutation(scheduleApi.addJob)
export const useRemoveVisitJob = () => useApiMutation(scheduleApi.removeJob)
export const useAcceptRequest = () => useApiMutation(scheduleApi.acceptRequest)
export const useDeclineRequest = () => useApiMutation(scheduleApi.declineRequest)
