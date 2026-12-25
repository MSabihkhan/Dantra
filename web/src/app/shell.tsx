import { MoonIcon, PlusIcon, SunIcon, UserCircleIcon, WarningIcon, WifiSlashIcon } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { type Me, useMe } from '@/api/auth'
import { ContactLink } from '@/components/shared/contact-link'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/hooks/use-online'
import { daysBetween, formatDay, formatDayNear, todayText } from '@/lib/datetime'
import { can } from '@/lib/permissions'
import { setTheme, useIsDark } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { BranchProvider } from './branch'
import { mainNav, type NavItem, phoneTabs } from './nav'
import { PageSkeleton } from './page-skeleton'

export function Shell() {
  const me = useMe()
  const { pathname } = useLocation()
  const section = pathname.split('/')[1]
  // Booking is one focused task with its own bottom bar, so the tabs step aside.
  const showTabs = section !== 'new'

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <Sidebar me={me} />
      <div className="min-w-0">
        <Notices me={me} />
        <main
          id="main"
          className={cn(
            'mx-auto max-w-[1400px] px-4 pt-[max(1rem,env(safe-area-inset-top))] md:px-6 md:pt-6 md:pb-10',
            showTabs ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]' : 'pb-[calc(9rem+env(safe-area-inset-bottom))]',
          )}
        >
          <motion.div
            key={section}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <BranchProvider
              fallback={(query) => {
                if (query.isPending) return <PageSkeleton />
                if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
                // No branch yet: settings and the account page still have to work.
                if (section === 'settings' || section === 'more') return <Page />
                return (
                  <EmptyState
                    title="No branch yet"
                    text="Add your clinic's first branch and chairs to start booking."
                    action={
                      can(me.role, 'settings.manage') && (
                        <Button asChild>
                          <Link to="/settings">Open settings</Link>
                        </Button>
                      )
                    }
                  />
                )
              }}
            >
              <Page />
            </BranchProvider>
          </motion.div>
        </main>
      </div>
      {showTabs && <TabBar me={me} />}
    </div>
  )
}

const Page = () => (
  <Suspense fallback={<PageSkeleton />}>
    <Outlet />
  </Suspense>
)

function Notices({ me }: { me: Me }) {
  const online = useOnline()
  const { status, paid_until, tier } = me.subscription
  const trialEnding = me.role === 'owner' && status === 'active' && tier === 'trial' && paid_until && daysBetween(todayText(), paid_until) <= 3
  return (
    <div className="sticky top-0 z-30">
      <AnimatePresence>
        {!online && (
          <motion.p
            key="offline"
            role="status"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-center gap-2 bg-foreground px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm text-background"
          >
            <WifiSlashIcon className="size-4 shrink-0" aria-hidden />
            No internet. You may be seeing old information.
          </motion.p>
        )}
      </AnimatePresence>
      {trialEnding && (
        <p role="status" className="border-b bg-card px-4 py-2 text-center text-sm">
          Your free trial ends {formatDayNear(paid_until).replace(/^To/, 'to')}. To keep booking after that, write to <ContactLink />.
        </p>
      )}
      {(status === 'read_only' || (status === 'grace' && me.role === 'owner')) && (
        <p role="status" className="flex items-center justify-center gap-2 border-b bg-card px-4 py-2 text-sm text-warning">
          <WarningIcon weight="fill" className="size-4 shrink-0" aria-hidden />
          {status === 'read_only'
            ? 'Your plan has ended. You can look at everything, but not add or change.'
            : `Your plan ended${paid_until ? ` on ${formatDay(paid_until)}` : ''}. Please renew soon to keep booking.`}
        </p>
      )}
    </div>
  )
}

const SIDE_ROW =
  'flex h-(--control) items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground'

function Sidebar({ me }: { me: Me }) {
  const dark = useIsDark()
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card px-3 py-5 md:flex">
      <p className="mb-4 truncate px-3 font-semibold tracking-tight" title={me.clinic.name}>
        {me.clinic.name}
      </p>
      <Button asChild className="mb-4 justify-start px-3">
        <Link to="/new">
          <PlusIcon weight="bold" />
          New booking
        </Link>
      </Button>
      <nav aria-label="Main" className="grid gap-0.5">
        {mainNav(me.role).map((item) => (
          <SideLink key={item.to} item={item} />
        ))}
      </nav>
      <div className="mt-auto grid gap-0.5">
        <button type="button" onClick={() => setTheme(dark ? 'light' : 'dark')} className={SIDE_ROW}>
          {dark ? <SunIcon className="size-5 shrink-0" aria-hidden /> : <MoonIcon className="size-5 shrink-0" aria-hidden />}
          {dark ? 'Light mode' : 'Dark mode'}
        </button>
        <SideLink item={{ to: '/more', label: me.full_name, icon: UserCircleIcon }} />
      </div>
    </aside>
  )
}

function SideLink({ item: { to, label, icon: IconPart } }: { item: NavItem }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={SIDE_ROW}
    >
      {({ isActive }) => (
        <>
          <IconPart className="size-5 shrink-0" weight={isActive ? 'fill' : 'regular'} aria-hidden />
          <span className="truncate">{label}</span>
        </>
      )}
    </NavLink>
  )
}

function TabBar({ me }: { me: Me }) {
  const tabs = phoneTabs(me.role)
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {tabs.slice(0, 2).map((item) => (
        <TabLink key={item.to} item={item} />
      ))}
      <Link
        to="/new"
        className="group flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium text-primary outline-none"
      >
        <span className="flex h-9 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-transform group-focus-visible:ring-3 group-focus-visible:ring-ring/50 group-active:scale-[0.94]">
          <PlusIcon weight="bold" className="size-5" aria-hidden />
        </span>
        New
      </Link>
      {tabs.slice(2).map((item) => (
        <TabLink key={item.to} item={item} />
      ))}
    </nav>
  )
}

function TabLink({ item: { to, label, icon: IconPart } }: { item: NavItem }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className="relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors outline-none focus-visible:bg-muted active:text-foreground aria-[current=page]:text-primary"
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="tab-line"
              transition={{ type: 'spring', stiffness: 500, damping: 42 }}
              className="absolute top-0 h-0.5 w-10 rounded-full bg-primary"
            />
          )}
          <IconPart className="size-6" weight={isActive ? 'fill' : 'regular'} aria-hidden />
          {label}
        </>
      )}
    </NavLink>
  )
}
