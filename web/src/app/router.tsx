import { lazy } from 'react'
import { createBrowserRouter, useRouteError } from 'react-router'
import { EmptyState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { RequireLogin, RequirePermission } from './guards'

// One line per screen. Each loads only when it is opened. The shell is separate
// too, so a patient opening /my never downloads the staff screens.
const Shell = lazy(() => import('./shell').then((m) => ({ default: m.Shell })))
const LoginPage = lazy(() => import('@/features/auth/login-page'))
const SignupPage = lazy(() => import('@/features/signup/signup-page'))
const SetupPage = lazy(() => import('@/features/setup/setup-page'))
const ChangePasswordPage = lazy(() => import('@/features/auth/change-password-page'))
const TodayPage = lazy(() => import('@/features/today/today-page'))
const BookingPage = lazy(() => import('@/features/booking/booking-page'))
const PatientsPage = lazy(() => import('@/features/patients/patients-page'))
const PatientPage = lazy(() => import('@/features/patients/patient-page'))
const MoneyPage = lazy(() => import('@/features/money/money-page'))
const FollowupsPage = lazy(() => import('@/features/followups/followups-page'))
const RequestsPage = lazy(() => import('@/features/requests/requests-page'))
const SettingsPage = lazy(() => import('@/features/settings/settings-page'))
const ReportsPage = lazy(() => import('@/features/reports/reports-page'))
const MorePage = lazy(() => import('@/features/more/more-page'))
const ControlPage = lazy(() => import('@/features/control/control-page'))
const PortalPage = lazy(() => import('@/features/portal/portal-page'))

/** Usually a new version was put online while this tab was open. Reloading fixes that. */
function CrashPage() {
  console.error(useRouteError())
  return (
    <div className="grid min-h-dvh place-items-center">
      <EmptyState
        title="This page did not open"
        text="Load it again. Nothing you saved is lost."
        action={<Button onClick={() => window.location.reload()}>Load again</Button>}
      />
    </div>
  )
}

export const router = createBrowserRouter([
  {
    errorElement: <CrashPage />,
    children: [
      // Patients. Never behind the staff login.
      { path: '/my', element: <PortalPage /> },
      // Us. Its own login, not a clinic's.
      { path: '/admin', element: <ControlPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { element: <RequireLogin passwordPage />, children: [{ path: '/change-password', element: <ChangePasswordPage /> }] },
      {
        element: <RequireLogin />,
        children: [
          { path: '/setup', element: <RequirePermission permission="settings.manage"><SetupPage /></RequirePermission> },
          {
            element: <Shell />,
            children: [
              { path: '/', element: <TodayPage /> },
              { path: '/new', element: <BookingPage /> },
              { path: '/patients', element: <PatientsPage /> },
              { path: '/patients/:id', element: <PatientPage /> },
              { path: '/money', element: <RequirePermission permission="money.use"><MoneyPage /></RequirePermission> },
              { path: '/followups', element: <FollowupsPage /> },
              { path: '/requests', element: <RequestsPage /> },
              { path: '/settings/*', element: <RequirePermission permission="settings.manage"><SettingsPage /></RequirePermission> },
              { path: '/reports', element: <RequirePermission permission="reports.view"><ReportsPage /></RequirePermission> },
              { path: '/more', element: <MorePage /> },
              { path: '*', element: <EmptyState title="Page not found" text="Use the menu to go back to a page." /> },
            ],
          },
        ],
      },
    ],
  },
])
