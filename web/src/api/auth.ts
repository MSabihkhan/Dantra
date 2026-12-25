import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, http } from './client'
import { useApiMutation } from './hooks'

export type Role = 'owner' | 'dentist' | 'receptionist'

export interface Me {
  staff_id: number
  full_name: string
  username: string
  role: Role
  takes_patients: boolean
  must_change_password: boolean
  two_step_enabled: boolean
  clinic: { public_id: string; name: string }
  subscription: { tier: string; status: 'active' | 'grace' | 'read_only'; paid_until?: string | null }
}

export const authApi = {
  me: () => http.get<Me>('/auth/me'),
  login: (body: { username: string; password: string; code?: string }) => http.post<Me>('/auth/login', body),
  logout: () => http.post<void>('/auth/logout'),
  changePassword: (body: { current_password: string; new_password: string }) => http.post<void>('/auth/password', body),
  startTwoStep: () => http.post<{ secret: string; otpauth_url: string }>('/auth/two-step/start'),
  enableTwoStep: (body: { code: string }) => http.post<void>('/auth/two-step/enable', body),
  disableTwoStep: (body: { password: string }) => http.post<void>('/auth/two-step/disable', body),
}

export const authKeys = { me: ['me'] as const }

/** null = not logged in. */
export const useSession = () =>
  useQuery({
    queryKey: authKeys.me,
    queryFn: async (): Promise<Me | null> => {
      try {
        return await authApi.me()
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: 5 * 60_000,
  })

/** The logged-in person. Only for screens inside the app shell. */
export function useMe(): Me {
  const { data } = useSession()
  if (!data) throw new Error('useMe needs a logged-in user')
  return data
}

export function useSetMe() {
  const queryClient = useQueryClient()
  return (me: Me | null) => queryClient.setQueryData(authKeys.me, me)
}

export const useChangePassword = () => useApiMutation(authApi.changePassword)
export const useStartTwoStep = () => useApiMutation(authApi.startTwoStep)
export const useEnableTwoStep = () => useApiMutation(authApi.enableTwoStep)
export const useDisableTwoStep = () => useApiMutation(authApi.disableTwoStep)
