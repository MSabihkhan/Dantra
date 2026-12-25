import {
  CalendarXIcon,
  ClockIcon,
  DeviceMobileIcon,
  DownloadSimpleIcon,
  type Icon,
  SealCheckIcon,
  StorefrontIcon,
  TagIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react'

export interface SectionInfo {
  path: string
  title: string
  about: string
  icon: Icon
}
/** The settings menu, in the order a new clinic needs them. */
export const SECTIONS = [
  { path: 'staff', title: 'Staff', about: 'Who can sign in, and passwords', icon: UsersThreeIcon },
  { path: 'places', title: 'Branches and chairs', about: 'Addresses, phones and chairs', icon: StorefrontIcon },
  { path: 'hours', title: 'Working hours', about: 'Each dentist, day by day', icon: ClockIcon },
  { path: 'time-off', title: 'Time off and holidays', about: 'Leave, closed days, broken chairs', icon: CalendarXIcon },
  { path: 'prices', title: 'Price list', about: 'Treatments, prices and length', icon: TagIcon },
  { path: 'patient-page', title: 'Patient page and reminders', about: 'What patients can change online', icon: DeviceMobileIcon },
  { path: 'export', title: 'Download data', about: 'Patients and payments for Excel', icon: DownloadSimpleIcon },
  { path: 'plan', title: 'Your plan', about: 'Subscription and end date', icon: SealCheckIcon },
] as const satisfies SectionInfo[]
