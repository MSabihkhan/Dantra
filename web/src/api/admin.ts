import { useQuery } from '@tanstack/react-query'
import { BASE, http } from './client'

/** Owners only, except health. */
export interface PilotReport {
  visits: number
  completed: number
  no_shows: number
  cancelled: number
  overrides: number
  refusals: { code: string; count: number }[]
}
export interface AuditEntry {
  at: string
  action: string
  by?: string | null
  actor: string
  old_row?: Record<string, unknown> | null
  new_row?: Record<string, unknown> | null
}

export const adminApi = {
  pilot: (from: string, to: string) => http.get<PilotReport>('/reports/pilot', { from, to }),
  audit: (table: string, rowId: number) => http.get<AuditEntry[]>('/audit', { table, row_id: rowId }),
  health: () => http.get<{ ok: true }>('/health'),
}

/** Plain links: <a href={EXPORT_URLS.patients} download>. */
export const EXPORT_URLS = {
  patients: `${BASE}/export/patients.csv`,
  payments: `${BASE}/export/payments.csv`,
}

export const adminKeys = {
  pilot: (from: string, to: string) => ['reports', 'pilot', from, to] as const,
  audit: (table: string, rowId: number) => ['audit', table, rowId] as const,
}

export const usePilotReport = (from: string, to: string) =>
  useQuery({ queryKey: adminKeys.pilot(from, to), queryFn: () => adminApi.pilot(from, to) })
export const useAudit = (table: string, rowId: number) =>
  useQuery({ queryKey: adminKeys.audit(table, rowId), queryFn: () => adminApi.audit(table, rowId) })
