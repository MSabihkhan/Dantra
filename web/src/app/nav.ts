import {
  BellRingingIcon,
  CalendarDotsIcon,
  ChartBarIcon,
  DotsThreeCircleIcon,
  GearSixIcon,
  type Icon,
  UsersIcon,
  WalletIcon,
} from '@phosphor-icons/react'
import type { Role } from '@/api/auth'
import { can } from '@/lib/permissions'

export interface NavItem {
  to: string
  label: string
  icon: Icon
}
const ITEMS = {
  today: { to: '/', label: 'Today', icon: CalendarDotsIcon },
  patients: { to: '/patients', label: 'Patients', icon: UsersIcon },
  money: { to: '/money', label: 'Money', icon: WalletIcon },
  followups: { to: '/followups', label: 'Follow-ups', icon: BellRingingIcon },
  reports: { to: '/reports', label: 'Reports', icon: ChartBarIcon },
  settings: { to: '/settings', label: 'Settings', icon: GearSixIcon },
  more: { to: '/more', label: 'More', icon: DotsThreeCircleIcon },
} satisfies Record<string, NavItem>

/** Everything this role can open, in order. */
export function mainNav(role: Role): NavItem[] {
  return [
    ITEMS.today,
    ITEMS.patients,
    ...(can(role, 'money.use') ? [ITEMS.money] : []),
    ITEMS.followups,
    ...(can(role, 'reports.view') ? [ITEMS.reports] : []),
    ...(can(role, 'settings.manage') ? [ITEMS.settings] : []),
  ]
}

/** The four tabs around the New button. Dentists cannot use Money, so they get Follow-ups. */
export function phoneTabs(role: Role): NavItem[] {
  return [ITEMS.today, ITEMS.patients, can(role, 'money.use') ? ITEMS.money : ITEMS.followups, ITEMS.more]
}

/** What is left over for the More page on a phone. */
export function moreNav(role: Role): NavItem[] {
  const tabs = phoneTabs(role)
  return mainNav(role).filter((item) => !tabs.includes(item))
}
