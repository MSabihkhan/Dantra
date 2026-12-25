import { useMutation, useQueryClient } from '@tanstack/react-query'

/**
 * Every write goes through this. After it succeeds, everything on screen is
 * fetched again. One payment can change a balance, a job, the dues list and the
 * daily report, so listing keys by hand would leave old numbers on screen.
 * Only what is visible reloads now; the rest reloads when it is opened.
 */
export function useApiMutation<Args = void, Result = unknown>(run: (args: Args) => Promise<Result>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      void queryClient.invalidateQueries()
    },
  })
}
