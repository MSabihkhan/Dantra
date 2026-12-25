import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PortalSettings } from './clinic'
import { http } from './client'
import type { VisitKind, VisitStatus } from './schedule'

/**
 * What a patient sees through their private link. It uses its own cookie; a 401
 * here is `link_expired` and never sends anyone to the staff login.
 */
export interface PortalVisit {
  id: number
  kind: VisitKind
  starts_at: string
  ends_at: string
  status: VisitStatus
  dentist: string
  branch: string
  branch_phone?: string | null
  treatments: string[]
  can_move: boolean
  can_cancel: boolean
  change_deadline: string
  request?: { id: number; kind: 'move' | 'cancel'; wanted_start?: string | null } | null
}
export interface PortalHome {
  /** First name only. */
  patient: string
  clinic: { name: string; branches: { name: string; address?: string | null; phone?: string | null }[] }
  settings: Pick<PortalSettings, 'move_mode' | 'cancel_mode' | 'change_cutoff_hours'>
  upcoming: PortalVisit[]
  past: PortalVisit[]
}
export interface PortalSlot { starts_at: string; ends_at: string }

export const portalApi = {
  openSession: (token: string) => http.post<PortalHome>('/portal/session', { token }),
  me: () => http.get<PortalHome>('/portal/me'),
  /** `days` is at most 14 per call; times are at most 60 days ahead. */
  slots: (visitId: number, from: string, days: number) =>
    http.get<PortalSlot[]>(`/portal/visits/${visitId}/slots`, { from, days }),
  move: ({ id, ...body }: { id: number; starts_at: string; message?: string }) =>
    http.post<PortalHome>(`/portal/visits/${id}/move`, body),
  cancel: ({ id, ...body }: { id: number; message?: string }) => http.post<PortalHome>(`/portal/visits/${id}/cancel`, body),
  withdrawRequest: (requestId: number) => http.delete<PortalHome>(`/portal/requests/${requestId}`),
}

export const portalKeys = {
  home: ['portal', 'home'] as const,
  slots: (visitId: number, from: string, days: number) => ['portal', 'slots', visitId, from, days] as const,
}

/** Pass the token from the link once; without it the cookie from earlier is used. */
export const usePortalHome = (token?: string) =>
  useQuery({
    queryKey: portalKeys.home,
    queryFn: () => (token ? portalApi.openSession(token) : portalApi.me()),
    staleTime: 60_000,
  })
export const usePortalSlots = (visitId: number, from: string, days: number) =>
  useQuery({ queryKey: portalKeys.slots(visitId, from, days), queryFn: () => portalApi.slots(visitId, from, days) })

/** Every portal write answers with the whole home page, so it goes straight on screen. */
function usePortalMutation<Args>(run: (args: Args) => Promise<PortalHome>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: (home) => {
      queryClient.setQueryData(portalKeys.home, home)
      void queryClient.invalidateQueries({ queryKey: ['portal', 'slots'] })
    },
  })
}
export const usePortalMove = () => usePortalMutation(portalApi.move)
export const usePortalCancel = () => usePortalMutation(portalApi.cancel)
export const usePortalWithdraw = () => usePortalMutation(portalApi.withdrawRequest)
