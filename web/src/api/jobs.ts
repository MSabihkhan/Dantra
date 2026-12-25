import { useQuery } from '@tanstack/react-query'
import { http } from './client'
import { useApiMutation } from './hooks'

export interface Procedure {
  id: number
  name: string
  default_price: number
  default_sessions: number
  default_minutes: number
  follow_up_days?: number | null
  active: boolean
}
export type ProcedureInput = Omit<Procedure, 'id'>

/** One treatment for one patient. It is also the bill. */
export interface Job {
  id: number
  procedure: string
  tooth?: string | null
  dentist_id?: number | null
  dentist?: string | null
  status: 'open' | 'done' | 'cancelled'
  planned_sessions: number
  sessions_done: number
  agreed_price: number
  discount: number
  balance: number
  minutes: number
}
interface JobBase {
  patient_id: number
  procedure_id: number
  tooth?: string | null
  dentist_id?: number | null
  /** More than 0 is for owners only. */
  discount: number
}
/** Needs the finished checkup, or a written reason for having none. Never both. */
export type JobInput = JobBase & ({ checkup_session_id: number } | { checkup_skip_reason: string })

export interface CheckupToAssign {
  id: number
  patient_id: number
  full_name: string
  complaint: string
  notes?: string | null
  dentist: string
  starts_at: string
}

export const jobsApi = {
  procedures: (includeInactive = false) =>
    http.get<Procedure[]>('/procedures', { include_inactive: includeInactive || undefined }),
  createProcedure: (body: ProcedureInput) => http.post<Procedure>('/procedures', body),
  updateProcedure: ({ id, ...body }: ProcedureInput & { id: number }) => http.patch<Procedure>(`/procedures/${id}`, body),
  create: (body: JobInput) => http.post<Job>('/jobs', body),
  setDiscount: ({ id, discount }: { id: number; discount: number }) => http.patch<Job>(`/jobs/${id}/discount`, { discount }),
  complete: (id: number) => http.post<Job>(`/jobs/${id}/complete`),
  cancel: (id: number) => http.post<Job>(`/jobs/${id}/cancel`),
  checkupsToAssign: (from: string) => http.get<CheckupToAssign[]>('/checkups/to-assign', { from }),
}

export const jobKeys = {
  procedures: (includeInactive: boolean) => ['procedures', includeInactive] as const,
  checkupsToAssign: (from: string) => ['checkups-to-assign', from] as const,
}

export const useProcedures = (includeInactive = false) =>
  useQuery({
    queryKey: jobKeys.procedures(includeInactive),
    queryFn: () => jobsApi.procedures(includeInactive),
    staleTime: 5 * 60_000,
  })
export const useCheckupsToAssign = (from: string) =>
  useQuery({ queryKey: jobKeys.checkupsToAssign(from), queryFn: () => jobsApi.checkupsToAssign(from) })

export const useCreateProcedure = () => useApiMutation(jobsApi.createProcedure)
export const useUpdateProcedure = () => useApiMutation(jobsApi.updateProcedure)
export const useCreateJob = () => useApiMutation(jobsApi.create)
export const useSetDiscount = () => useApiMutation(jobsApi.setDiscount)
export const useCompleteJob = () => useApiMutation(jobsApi.complete)
export const useCancelJob = () => useApiMutation(jobsApi.cancel)
