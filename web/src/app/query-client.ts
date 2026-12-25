import { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { authKeys, type Me } from '@/api/auth'
import { ApiError, setGlobalProblemHandler } from '@/api/client'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Try again only for a bad connection or a server fault, never for a clear "no".
      retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
    },
  },
})

const updateMe = (change: (me: Me) => Me | null) =>
  queryClient.setQueryData<Me | null>(authKeys.me, (me) => (me ? change(me) : me))

// The guards and the banner read "me", so changing it is enough to change the screen.
setGlobalProblemHandler((problem) => {
  if (problem === 'not_logged_in') updateMe(() => null)
  if (problem === 'password_change_required') updateMe((me) => ({ ...me, must_change_password: true }))
  if (problem === 'subscription_read_only') {
    updateMe((me) => ({ ...me, subscription: { ...me.subscription, status: 'read_only' } }))
    toast.error('Your plan has ended. You can look, but not add or change.')
  }
})
