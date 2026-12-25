import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Me } from './auth'
import { hasCode, http } from './client'
import { useApiMutation } from './hooks'

/** Our own admin page. Its login has nothing to do with a clinic's. */
export interface ClinicRow {
  id: number
  name: string
  created_at: string
  tier: string
  paid_until?: string | null
  grace_days: number
  status: Me['subscription']['status']
  owner?: string | null
  username?: string | null
  phone?: string | null
  email?: string | null
  last_login?: string | null
}
export interface Plan {
  tier: string
  paid_until: string | null
  grace_days: number
}
export interface NewOwnerPassword {
  username: string
  temporary_password: string
}

const LOGIN = ['control', 'signed-in']

export const controlApi = {
  login: (body: { username: string; password: string }) => http.post<{ username: string }>('/control/login', body),
  logout: () => http.post<void>('/control/logout'),
  clinics: () => http.get<ClinicRow[]>('/control/clinics'),
  setPlan: ({ id, ...plan }: Plan & { id: number }) => http.put<ClinicRow>(`/control/clinics/${id}/plan`, plan),
  resetOwner: (id: number) => http.post<NewOwnerPassword>(`/control/clinics/${id}/reset-owner`),
  signup: () => http.get<{ open: boolean }>('/control/signup'),
  setSignup: (open: boolean) => http.put<{ open: boolean }>('/control/signup', { open }),
}

/** An ended login shows the sign-in form again, whatever was being done. */
async function orSignOut<T>(client: QueryClient, work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    if (hasCode(error, 'not_logged_in')) client.setQueryData(LOGIN, false)
    throw error
  }
}

/** false = not signed in. The clinic list doubles as the question "am I signed in?". */
export function useAdminSession() {
  const client = useQueryClient()
  return useQuery({
    queryKey: LOGIN,
    queryFn: async () => {
      try {
        client.setQueryData(['control', 'clinics'], await controlApi.clinics())
        return true
      } catch (error) {
        if (hasCode(error, 'not_logged_in')) return false
        throw error
      }
    },
    staleTime: Infinity,
  })
}

export function useSetAdminSession() {
  const client = useQueryClient()
  return (signedIn: boolean) => {
    if (!signedIn) client.removeQueries({ queryKey: ['control'], predicate: (q) => q.queryKey[1] !== LOGIN[1] })
    client.setQueryData(LOGIN, signedIn)
  }
}

export function useClinics() {
  const client = useQueryClient()
  return useQuery({ queryKey: ['control', 'clinics'], queryFn: () => orSignOut(client, controlApi.clinics()) })
}
export function useSignupSwitch() {
  const client = useQueryClient()
  return useQuery({ queryKey: ['control', 'signup'], queryFn: () => orSignOut(client, controlApi.signup()) })
}
export function useControlMutation<Args, Result>(run: (args: Args) => Promise<Result>) {
  const client = useQueryClient()
  return useApiMutation((args: Args) => orSignOut(client, run(args)))
}
