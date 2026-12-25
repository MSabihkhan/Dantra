import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { BASE, http } from './client'
import { useApiMutation } from './hooks'
import type { Job } from './jobs'
import type { Payment } from './money'
import type { VisitKind, VisitStatus } from './schedule'

/** A row of the patient search. */
export interface PatientRow {
  id: number
  patient_no: number | string
  full_name: string
  phone: string
  medical_alerts?: string | null
}
export interface Patient extends PatientRow {
  email?: string | null
  gender?: string | null
  date_of_birth?: string | null
  address?: string | null
  contact_consent: boolean
  created_at: string
}
export interface PatientInput {
  full_name: string
  phone: string
  email?: string | null
  gender?: string | null
  date_of_birth?: string | null
  address?: string | null
  medical_alerts?: string | null
  contact_consent: boolean
}
export interface PatientVisit {
  id: number
  kind: VisitKind
  starts_at: string
  ends_at: string
  status: VisitStatus
  dentist: string
  treatments?: string | null
  complaint?: string | null
  notes?: string | null
}
export type ToothCondition =
  | 'caries' | 'filled' | 'crown' | 'missing' | 'root_canal' | 'fracture' | 'mobile' | 'implant' | 'other'
export interface ChartTooth { tooth: string; condition?: ToothCondition | null; work?: string | null }
export interface FindingInput { tooth: string; surface?: string | null; condition: ToothCondition; note?: string | null }
export type FileKind = 'xray' | 'photo' | 'document'
export interface PatientFile { id: number; kind: FileKind; note?: string | null; uploaded_at: string }
export interface Statement {
  lines: { job_id: number; procedure: string; tooth?: string | null; net_price: number; paid: number; balance: number }[]
  payments: Payment[]
  balance: number
}

export interface PortalLink { url: string; expires_on: string }

export const patientsApi = {
  search: (q: string, signal?: AbortSignal) => http.get<PatientRow[]>('/patients', { q }, signal),
  create: (body: PatientInput) => http.post<Patient>('/patients', body),
  get: (id: number) => http.get<Patient>(`/patients/${id}`),
  update: ({ id, ...body }: PatientInput & { id: number }) => http.patch<Patient>(`/patients/${id}`, body),
  visits: (id: number) => http.get<PatientVisit[]>(`/patients/${id}/visits`),
  jobs: (id: number) => http.get<Job[]>(`/patients/${id}/jobs`),
  chart: (id: number) => http.get<ChartTooth[]>(`/patients/${id}/chart`),
  addFinding: ({ patient_id, ...body }: FindingInput & { patient_id: number }) =>
    http.post<{ id: number }>(`/patients/${patient_id}/findings`, body),
  files: (id: number) => http.get<PatientFile[]>(`/patients/${id}/files`),
  uploadFile: ({ patient_id, file, kind, note }: { patient_id: number; file: File; kind: FileKind; note?: string }) => {
    const form = new FormData()
    form.set('file', file)
    form.set('kind', kind)
    if (note) form.set('note', note)
    return http.post<{ id: number }>(`/patients/${patient_id}/files`, form)
  },
  /** `replace` makes every older link of this patient stop working. */
  portalLink: ({ patient_id, replace = false }: { patient_id: number; replace?: boolean }) =>
    http.post<PortalLink>(`/patients/${patient_id}/portal-link`, { replace }),
  statement: (id: number) => http.get<Statement>(`/patients/${id}/statement`),
}

/** Link to the file itself, for <img src> or a new tab. */
export const fileUrl = (fileId: number): string => `${BASE}/files/${fileId}`

export const patientKeys = {
  search: (q: string) => ['patients', 'search', q] as const,
  one: (id: number) => ['patients', id] as const,
  part: (id: number, part: 'visits' | 'jobs' | 'chart' | 'files' | 'statement') => ['patients', id, part] as const,
}

const forId = (id?: number) => ({ enabled: id !== undefined })

export const usePatientSearch = (q: string) =>
  useQuery({
    queryKey: patientKeys.search(q),
    queryFn: ({ signal }) => patientsApi.search(q, signal),
    placeholderData: keepPreviousData,
  })
export const usePatient = (id?: number) =>
  useQuery({ queryKey: patientKeys.one(id!), queryFn: () => patientsApi.get(id!), ...forId(id) })
export const usePatientVisits = (id?: number) =>
  useQuery({ queryKey: patientKeys.part(id!, 'visits'), queryFn: () => patientsApi.visits(id!), ...forId(id) })
export const usePatientJobs = (id?: number) =>
  useQuery({ queryKey: patientKeys.part(id!, 'jobs'), queryFn: () => patientsApi.jobs(id!), ...forId(id) })
/** Owners and dentists only. */
export const usePatientChart = (id?: number) =>
  useQuery({ queryKey: patientKeys.part(id!, 'chart'), queryFn: () => patientsApi.chart(id!), ...forId(id) })
export const usePatientFiles = (id?: number) =>
  useQuery({ queryKey: patientKeys.part(id!, 'files'), queryFn: () => patientsApi.files(id!), ...forId(id) })
/** Owners and receptionists only. */
export const usePatientStatement = (id?: number) =>
  useQuery({ queryKey: patientKeys.part(id!, 'statement'), queryFn: () => patientsApi.statement(id!), ...forId(id) })

export const useCreatePatient = () => useApiMutation(patientsApi.create)
export const useUpdatePatient = () => useApiMutation(patientsApi.update)
export const useAddFinding = () => useApiMutation(patientsApi.addFinding)
export const usePortalLink = () => useApiMutation(patientsApi.portalLink)
export const useUploadFile = () => useApiMutation(patientsApi.uploadFile)
