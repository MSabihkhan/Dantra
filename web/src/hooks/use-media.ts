import { useSyncExternalStore } from 'react'

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
  )
}

/** Same line as Tailwind's `md:`. Prefer `md:` classes; use this only when the markup itself must differ. */
export const useIsPhone = (): boolean => useMedia('(max-width: 767.98px)')
