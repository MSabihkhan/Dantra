import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useMe, useSession } from '@/api/auth'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { can, type Permission } from '@/lib/permissions'
import { PageSkeleton } from './page-skeleton'

/** Lets a logged-in person through; sends everyone else to login or to a new password. */
export function RequireLogin({ passwordPage = false }: { passwordPage?: boolean }) {
  const session = useSession()
  const location = useLocation()
  if (session.isPending) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <PageSkeleton />
      </div>
    )
  }
  if (session.data === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <ErrorState error={session.error} onRetry={() => void session.refetch()} />
      </div>
    )
  }
  if (!session.data) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (session.data.must_change_password !== passwordPage) {
    return <Navigate to={passwordPage ? '/' : '/change-password'} replace />
  }
  return <Outlet />
}

/** The server refuses too; this keeps people from landing on a page of errors. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const me = useMe()
  if (!can(me.role, permission)) {
    return <EmptyState title="Not for your account" text="Ask the clinic owner if you need to open this page." />
  }
  return children
}
