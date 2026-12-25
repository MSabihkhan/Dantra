import { CaretRightIcon } from '@phosphor-icons/react'
import { Navigate, NavLink, Route, Routes } from 'react-router'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/states'
import { ExportSection } from './export-section'
import { HoursSection } from './hours-section'
import { useSideMenu } from './parts'
import { PatientPageSection } from './patient-page-section'
import { PlacesSection } from './places-section'
import { PlanSection } from './plan-section'
import { PricesSection } from './prices-section'
import { SECTIONS } from './sections'
import { StaffSection } from './staff-section'
import { TimeOffSection } from './time-off-section'

/** Phones: a list, then one section at a time. Computers: the list stays on the left. */
export default function SettingsPage() {
  const sideMenu = useSideMenu()
  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,46rem)] lg:gap-10">
      {sideMenu && <SideMenu />}
      <div className="min-w-0 max-lg:max-w-3xl">
        <Routes>
          <Route index element={sideMenu ? <Navigate to="staff" replace /> : <SectionList />} />
          <Route path="staff" element={<StaffSection />} />
          <Route path="places" element={<PlacesSection />} />
          <Route path="hours" element={<HoursSection />} />
          <Route path="time-off" element={<TimeOffSection />} />
          <Route path="prices" element={<PricesSection />} />
          <Route path="patient-page" element={<PatientPageSection />} />
          <Route path="export" element={<ExportSection />} />
          <Route path="plan" element={<PlanSection />} />
          <Route path="*" element={<EmptyState title="Page not found" text="Use the menu to go back to Settings." />} />
        </Routes>
      </div>
    </div>
  )
}

function SideMenu() {
  return (
    <nav aria-label="Settings" className="sticky top-6 self-start">
      <p className="mb-3 px-3 text-xl font-semibold tracking-tight">Settings</p>
      <ul className="grid gap-0.5">
        {SECTIONS.map(({ path, title }) => (
          <li key={path}>
            <NavLink
              to={`/settings/${path}`}
              className="flex h-(--control) items-center rounded-lg px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground"
            >
              {title}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function SectionList() {
  return (
    <>
      <PageHeader title="Settings" />
      <ul className="-mx-4 divide-y border-y bg-card md:mx-0 md:overflow-hidden md:rounded-lg md:border">
        {SECTIONS.map(({ path, title, about, icon: IconPart }) => (
          <li key={path}>
            <NavLink
              to={`/settings/${path}`}
              className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted"
            >
              <IconPart className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-muted-foreground">{about}</span>
              </span>
              <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </NavLink>
          </li>
        ))}
      </ul>
    </>
  )
}
