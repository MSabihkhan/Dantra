import { type Icon, TrayIcon, WarningCircleIcon } from '@phosphor-icons/react'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { errorMessage } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon?: Icon
  title: string
  /** What to do next, in one sentence. */
  text?: string
  action?: ReactNode
  className?: string
}
export function EmptyState({ icon: IconPart = TrayIcon, title, text, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <IconPart className="mb-3 size-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-[38ch] text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <WarningCircleIcon className="mb-3 size-8 text-destructive" aria-hidden />
      <p className="max-w-[42ch] font-medium">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

/** Red line of text inside a form or sheet. */
export function InlineError({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/8 px-3 py-2.5 text-sm text-destructive">
      <WarningCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 py-4">
          <Skeleton className="h-4 w-14" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

interface QueryViewProps<T> {
  query: UseQueryResult<T>
  /** Shown while loading. Match the size of the real content. */
  skeleton?: ReactNode
  /** Shown when the result is an empty list. */
  empty?: ReactNode
  children: (data: T) => ReactNode
}
/** Loading, error, empty or the data, in one place. Old data stays on screen if a refresh fails. */
export function QueryView<T>({ query, skeleton = <ListSkeleton />, empty, children }: QueryViewProps<T>) {
  if (query.data === undefined) {
    return query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : skeleton
  }
  if (empty && Array.isArray(query.data) && query.data.length === 0) return empty
  return children(query.data)
}
