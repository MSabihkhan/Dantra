import { createContext, type ReactNode, use, useMemo, useState } from 'react'
import { type Branch, useBranches } from '@/api/clinic'

interface BranchState {
  branch: Branch
  branches: Branch[]
  setBranch: (id: number) => void
}
const BranchContext = createContext<BranchState | null>(null)
const STORAGE_KEY = 'dental.branch'

/** The branch this device works in. Remembered on the device. */
// oxlint-disable-next-line react/only-export-components
export function useBranch(): BranchState {
  const state = use(BranchContext)
  if (!state) throw new Error('useBranch needs a clinic with a branch')
  return state
}

/** Draws `children` once a branch is known, otherwise `fallback` with the reason. */
export function BranchProvider({
  children,
  fallback,
}: {
  children: ReactNode
  fallback: (query: ReturnType<typeof useBranches>) => ReactNode
}) {
  const query = useBranches()
  const [chosen, setChosen] = useState(() => Number(localStorage.getItem(STORAGE_KEY)))
  const branches = query.data
  const state = useMemo<BranchState | null>(() => {
    if (!branches?.length) return null
    return {
      branches,
      branch: branches.find((b) => b.id === chosen) ?? branches[0],
      setBranch: (id) => {
        localStorage.setItem(STORAGE_KEY, String(id))
        setChosen(id)
      },
    }
  }, [branches, chosen])
  return state ? <BranchContext value={state}>{children}</BranchContext> : fallback(query)
}
