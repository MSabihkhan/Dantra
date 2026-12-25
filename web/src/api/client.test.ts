import { afterEach, expect, it, vi } from 'vitest'
import { ApiError, buildUrl, errorMessage, http, setGlobalProblemHandler } from './client'

const answer = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })))
const fail = (promise: Promise<unknown>) => promise.then(() => { throw new Error('should fail') }, (error: ApiError) => error)

afterEach(() => vi.unstubAllGlobals())

it('sends the CSRF header on writes only', async () => {
  answer(200, {})
  await http.post('/visits', { a: 1 })
  await http.get('/visits')
  const calls = vi.mocked(fetch).mock.calls
  expect((calls[0][1]!.headers as Record<string, string>)['X-Requested-With']).toBe('dental')
  expect((calls[1][1]!.headers as Record<string, string>)['X-Requested-With']).toBeUndefined()
})

it('skips empty query values', () => {
  expect(buildUrl('/patients', { q: '', day: undefined, limit: 0 })).toBe('/api/v1/patients?limit=0')
})

it('returns nothing for 204', async () => {
  answer(204)
  expect(await http.post('/auth/logout')).toBeUndefined()
})

it('keeps the code, message and fields', async () => {
  answer(422, { error: { code: 'invalid', message: 'Check the form.', fields: { phone: 'Too short.' } } })
  const error = await fail(http.post('/patients', {}))
  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 422, code: 'invalid', message: 'Check the form.', fields: { phone: 'Too short.' } })
})

it('gives plain words when the server or the internet is down', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })))
  expect(await fail(http.get('/staff'))).toMatchObject({ status: 502, code: 'server_error' })
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
  expect((await fail(http.get('/staff'))).code).toBe('offline')
  expect(errorMessage(new Error('x is undefined'))).toBe('Something went wrong. Please try again.')
})

it('tells the app about an ended login, but never for a patient link', async () => {
  const onProblem = vi.fn()
  setGlobalProblemHandler(onProblem)
  answer(401, { error: { code: 'not_logged_in', message: 'Please sign in.' } })
  await fail(http.get('/portal/me'))
  expect(onProblem).not.toHaveBeenCalled()
  await fail(http.get('/staff'))
  expect(onProblem).toHaveBeenCalledExactlyOnceWith('not_logged_in')
  answer(401, { error: { code: 'bad_login', message: 'Wrong password.' } })
  await fail(http.post('/auth/login', {}))
  expect(onProblem).toHaveBeenCalledTimes(1)
})
