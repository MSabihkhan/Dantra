import { useQuery } from '@tanstack/react-query'
import type { Me } from './auth'
import { http } from './client'

export interface SignupInput {
  clinic_name: string
  full_name: string
  phone: string
  email: string
  username: string
  password: string
}

export const signupApi = {
  info: () => http.get<{ open: boolean; trial_days: number }>('/signup'),
  /** Also logs the new owner in. */
  create: (body: SignupInput) => http.post<Me>('/signup', body),
}

/** Whether this server lets new clinics register themselves. */
export const useSignupInfo = () => useQuery({ queryKey: ['signup'], queryFn: signupApi.info, staleTime: Infinity })
