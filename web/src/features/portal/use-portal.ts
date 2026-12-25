import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, hasCode } from '@/api/client'
import { portalApi, portalKeys, type PortalHome } from '@/api/portal'
import { addDays, todayText } from '@/lib/datetime'

// Kept only in memory: the page takes it out of the address bar.
const token = window.location.hash.slice(1)
/** False when the page was loaded again without the link, so only the short session was left. */
export const cameFromLink = token !== ''
let opened = false

/** A session lasts an hour. If it ends while the page is open, the link opens a new one. */
async function withSession<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (!token || !hasCode(error, 'link_expired')) throw error
    await portalApi.openSession(token)
    return run()
  }
}

async function loadHome(): Promise<PortalHome> {
  if (!token || opened) return withSession(portalApi.me)
  const home = await portalApi.openSession(token)
  opened = true
  return home
}

// 'always': without internet, say so at once. The default waits in silence and sends the change later.
const networkMode = 'always'
const slotsKey = ['portal', 'slots'] as const

export const useHome = () =>
  useQuery({ queryKey: portalKeys.home, queryFn: loadHome, networkMode, staleTime: 30_000 })

/** The API looks at most 60 days ahead. Small pages, for slow internet. */
const DAYS_AHEAD = 60
const DAYS_PER_PAGE = 7

export const useSlotPages = (visitId: number) =>
  useInfiniteQuery({
    queryKey: [...slotsKey, visitId],
    // `days` counts the days after `from`.
    queryFn: async ({ client, pageParam }) => {
      try {
        return await withSession(() => portalApi.slots(visitId, pageParam, DAYS_PER_PAGE - 1))
      } catch (error) {
        // A clear "no", such as a replaced link or a passed deadline: the home page knows how to explain it.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          void client.invalidateQueries({ queryKey: portalKeys.home })
        }
        throw error
      }
    },
    initialPageParam: todayText(),
    getNextPageParam: (_page, _pages, from) => {
      const next = addDays(from, DAYS_PER_PAGE)
      return next > addDays(todayText(), DAYS_AHEAD) ? undefined : next
    },
    networkMode,
  })

function usePortalChange<Args>(run: (args: Args) => Promise<PortalHome>, isDone: (home: PortalHome, args: Args) => boolean) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode,
    mutationFn: async (args: Args) => {
      try {
        return await withSession(() => run(args))
      } catch (error) {
        // On bad internet the change may be saved although the answer was lost. Look before saying it failed.
        const home = await withSession(portalApi.me).catch(() => null)
        if (home && isDone(home, args)) return home
        if (home) queryClient.setQueryData(portalKeys.home, home)
        else void queryClient.invalidateQueries({ queryKey: portalKeys.home })
        throw error
      }
    },
    onSuccess: (home) => queryClient.setQueryData(portalKeys.home, home),
    // Old free times must not come back on screen.
    onSettled: () => queryClient.removeQueries({ queryKey: slotsKey }),
  })
}

const findVisit = (home: PortalHome, id: number) => home.upcoming.find((visit) => visit.id === id)

export const useMove = () =>
  usePortalChange(portalApi.move, (home, { id, starts_at }) => {
    const visit = findVisit(home, id)
    return visit?.starts_at === starts_at || visit?.request?.wanted_start === starts_at
  })
export const useCancel = () =>
  usePortalChange(portalApi.cancel, (home, { id }) => {
    const visit = findVisit(home, id) ?? home.past.find((past) => past.id === id)
    return visit?.status === 'cancelled' || visit?.request?.kind === 'cancel'
  })
/** Never counted as done after an error: the request may be gone because the clinic just answered it. */
export const useWithdraw = () => usePortalChange(portalApi.withdrawRequest, () => false)
