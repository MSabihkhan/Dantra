import { useMe } from '@/api/auth'

/** True when the plan has ended: reading works, saving does not. The shell already says why. */
export const useReadOnly = (): boolean => useMe().subscription.status === 'read_only'
