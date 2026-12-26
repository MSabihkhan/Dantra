import { useQuery } from '@tanstack/react-query'
import type { Role } from './auth'
import { http } from './client'
import { useApiMutation } from './hooks'

export interface Branch { id: number; name: string; address?: string | null; phone?: string | null }
export type BranchInput = Omit<Branch, 'id'>

export interface Chair { id: number; branch_id: number; name: string; active: boolean }

export interface Staff {
  id: number
  full_name: string
  phone?: string | null
  email?: string | null
  role: Role
  takes_patients: boolean
  active: boolean
  username?: string | null
}
export interface StaffCreate {
  full_name: string
  phone?: string | null
  email?: string | null
  role: Role
  takes_patients: boolean
  username: string
  temporary_password: string
}
export type StaffUpdate = Pick<Staff, 'full_name' | 'phone' | 'email' | 'role' | 'takes_patients' | 'active'>

export interface WorkingHours {
  id: number
  dentist_id: number
  branch_id: number
  /** 1 = Monday */
  weekday: number
  start_time: string
  end_time: string
  valid_from: string
  valid_to?: string | null
}
export interface WorkingHoursInput {
  branch_id: number
  valid_from: string
  hours: { weekday: number; start_time: string; end_time: string }[]
}

export interface TimeOff {
  id: number
  branch_id?: number | null
  dentist_id?: number | null
  dentist?: string | null
  chair_id?: number | null
  chair?: string | null
  starts_at: string
  ends_at: string
  reason: string
}
export type TimeOffInput = Omit<TimeOff, 'id' | 'dentist' | 'chair'>
export interface VisitToMove { id: number; starts_at: string; full_name: string; phone: string; dentist: string }

/** self: the patient does it alone. request: staff must accept. off: the patient must call. */
export type PortalMode = 'self' | 'request' | 'off'
export interface PortalSettings {
  portal_enabled: boolean
  move_mode: PortalMode
  cancel_mode: PortalMode
  /** 0 to 168 */
  change_cutoff_hours: number
  /** 1 to 168 */
  reminder_hours: number
}

export const clinicApi = {
  branches: () => http.get<Branch[]>('/branches'),
  createBranch: (body: BranchInput) => http.post<Branch>('/branches', body),
  updateBranch: ({ id, ...body }: BranchInput & { id: number }) => http.patch<Branch>(`/branches/${id}`, body),
  chairs: (branchId?: number) => http.get<Chair[]>('/chairs', { branch_id: branchId }),
  createChair: (body: { branch_id: number; name: string }) => http.post<Chair>('/chairs', body),
  updateChair: ({ id, ...body }: { id: number; name: string; active: boolean }) => http.patch<Chair>(`/chairs/${id}`, body),
  staff: () => http.get<Staff[]>('/staff'),
  createStaff: (body: StaffCreate) => http.post<Staff>('/staff', body),
  updateStaff: ({ id, ...body }: StaffUpdate & { id: number }) => http.patch<Staff>(`/staff/${id}`, body),
  resetPassword: ({ id, ...body }: { id: number; temporary_password: string }) =>
    http.post<void>(`/staff/${id}/reset-password`, body),
  workingHours: (dentistId?: number) => http.get<WorkingHours[]>('/working-hours', { dentist_id: dentistId }),
  setWorkingHours: ({ dentist_id, ...body }: WorkingHoursInput & { dentist_id: number }) =>
    http.put<WorkingHours[]>(`/working-hours/${dentist_id}`, body),
  timeOff: (from: string) => http.get<TimeOff[]>('/time-off', { from }),
  createTimeOff: (body: TimeOffInput) => http.post<{ id: number; visits_to_move: VisitToMove[] }>('/time-off', body),
  portalSettings: () => http.get<PortalSettings>('/settings/portal'),
  savePortalSettings: (body: PortalSettings) => http.put<PortalSettings>('/settings/portal', body),
  deleteTimeOff: (id: number) => http.delete<void>(`/time-off/${id}`),
}

export const clinicKeys = {
  branches: ['branches'] as const,
  chairs: (branchId?: number) => ['chairs', branchId ?? 'all'] as const,
  staff: ['staff'] as const,
  workingHours: (dentistId?: number) => ['working-hours', dentistId ?? 'all'] as const,
  timeOff: (from: string) => ['time-off', from] as const,
  portalSettings: ['portal-settings'] as const,
}

const SLOW_CHANGING = { staleTime: 5 * 60_000 }

export const useBranches = () => useQuery({ queryKey: clinicKeys.branches, queryFn: clinicApi.branches, ...SLOW_CHANGING })
export const useChairs = (branchId?: number) =>
  useQuery({ queryKey: clinicKeys.chairs(branchId), queryFn: () => clinicApi.chairs(branchId), ...SLOW_CHANGING })
export const useStaff = () => useQuery({ queryKey: clinicKeys.staff, queryFn: clinicApi.staff, ...SLOW_CHANGING })
/** Active staff who take patients. */
export const useDentists = () =>
  useQuery({
    queryKey: clinicKeys.staff,
    queryFn: clinicApi.staff,
    ...SLOW_CHANGING,
    select: (staff: Staff[]) => staff.filter((s) => s.takes_patients && s.active),
  })
export const useWorkingHours = (dentistId?: number) =>
  useQuery({ queryKey: clinicKeys.workingHours(dentistId), queryFn: () => clinicApi.workingHours(dentistId), ...SLOW_CHANGING })
export const useTimeOff = (from: string) =>
  useQuery({ queryKey: clinicKeys.timeOff(from), queryFn: () => clinicApi.timeOff(from) })
export const usePortalSettings = () =>
  useQuery({ queryKey: clinicKeys.portalSettings, queryFn: clinicApi.portalSettings, ...SLOW_CHANGING })

export const useCreateBranch = () => useApiMutation(clinicApi.createBranch)
export const useUpdateBranch = () => useApiMutation(clinicApi.updateBranch)
export const useCreateChair = () => useApiMutation(clinicApi.createChair)
export const useUpdateChair = () => useApiMutation(clinicApi.updateChair)
export const useCreateStaff = () => useApiMutation(clinicApi.createStaff)
export const useUpdateStaff = () => useApiMutation(clinicApi.updateStaff)
export const useResetPassword = () => useApiMutation(clinicApi.resetPassword)
export const useSetWorkingHours = () => useApiMutation(clinicApi.setWorkingHours)
export const useCreateTimeOff = () => useApiMutation(clinicApi.createTimeOff)
export const useSavePortalSettings = () => useApiMutation(clinicApi.savePortalSettings)
export const useDeleteTimeOff = () => useApiMutation(clinicApi.deleteTimeOff)
