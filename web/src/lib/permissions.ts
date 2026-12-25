import type { Role } from '@/api/auth'

/** Who may do what, from docs/api-contract.md. The server checks again; this only hides buttons. */
const RULES = {
  'money.use': ['owner', 'receptionist'], // payments, dues, expenses, daily report, statement
  'money.void': ['owner'], // void and refund
  'discount.set': ['owner'],
  'clinical.write': ['owner', 'dentist'], // chart, findings, visit notes, finish or cancel a treatment
  'settings.manage': ['owner'], // branches, chairs, staff, hours, time off, prices
  'reports.view': ['owner'], // monthly, pilot, export, audit
} satisfies Record<string, Role[]>

export type Permission = keyof typeof RULES
export const can = (role: Role, permission: Permission): boolean => (RULES[permission] as Role[]).includes(role)
