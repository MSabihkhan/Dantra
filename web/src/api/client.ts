/** Every request goes through here. Screens use the typed functions and hooks in the other files. */

export type ApiErrorCode =
  | 'not_logged_in' | 'link_expired' | 'bad_login' | 'code_required' | 'bad_code'
  | 'subscription_read_only'
  | 'forbidden' | 'csrf' | 'password_change_required'
  | 'not_found'
  | 'chair_clash' | 'patient_clash' | 'dentist_clash' | 'outside_hours' | 'time_off' | 'not_a_dentist'
  | 'checkup_needed' | 'checkup_has_no_jobs' | 'job_not_open' | 'bad_status' | 'already_exists'
  | 'overpaid' | 'day_closed'
  | 'too_late_to_change' | 'change_not_allowed' | 'slot_not_available' // patient portal
  | 'request_already_waiting' | 'request_already_answered'
  | 'invalid' | 'locked' | 'slow_down'
  | 'offline' | 'server_error' // made by this client, not by the API

export class ApiError extends Error {
  readonly status: number
  readonly code: ApiErrorCode
  /** Field name -> message, for `invalid`. */
  readonly fields: Record<string, string>

  constructor(status: number, code: ApiErrorCode, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

/** Plain text for any error, safe to show. */
export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'

export const hasCode = (error: unknown, ...codes: ApiErrorCode[]): boolean =>
  error instanceof ApiError && codes.includes(error.code)

/** The app listens for problems that change the whole screen (see app/query-client.ts). */
type GlobalProblem = 'not_logged_in' | 'subscription_read_only' | 'password_change_required'
let onGlobalProblem: (problem: GlobalProblem) => void = () => {}
export function setGlobalProblemHandler(handler: (problem: GlobalProblem) => void): void {
  onGlobalProblem = handler
}

type Query = Record<string, string | number | boolean | null | undefined>

export const BASE = '/api/v1'

export function buildUrl(path: string, query: Query = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const text = params.toString()
  return BASE + path + (text ? `?${text}` : '')
}

async function readError(response: Response): Promise<ApiError> {
  const fallback = 'The clinic system has a problem. Please try again in a minute.'
  try {
    const { error } = (await response.json()) as {
      error: { code: ApiErrorCode; message: string; fields?: Record<string, string> }
    }
    return new ApiError(response.status, error.code, error.message || fallback, error.fields)
  } catch {
    return new ApiError(response.status, 'server_error', fallback)
  }
}

async function request<T>(method: string, path: string, options: { query?: Query; body?: unknown; signal?: AbortSignal }) {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET') headers['X-Requested-With'] = 'dental'
  const isForm = options.body instanceof FormData
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: isForm ? (options.body as FormData) : options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal,
    })
  } catch (cause) {
    if (options.signal?.aborted) throw cause
    throw new ApiError(0, 'offline', 'No internet connection. Check it and try again.')
  }

  if (!response.ok) {
    const error = await readError(response)
    // A patient's expired link, or our admin login, must never touch the staff login.
    const isStaffCall = !path.startsWith('/portal/') && !path.startsWith('/control/')
    if (
      isStaffCall &&
      (error.code === 'not_logged_in' ||
        error.code === 'subscription_read_only' ||
        error.code === 'password_change_required')
    ) {
      onGlobalProblem(error.code)
    }
    throw error
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const http = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>('GET', path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path, {}),
}
