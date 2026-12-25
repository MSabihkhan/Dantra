import type { PortalSettings } from '@/api/clinic'

/** 48 -> "2 days", 24 -> "1 day", 5 -> "5 hours" */
export function formatHours(hours: number): string {
  const [count, unit] = hours > 0 && hours % 24 === 0 ? [hours / 24, 'day'] : [hours, 'hour']
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/** The reminder comes when the patient can no longer change the visit online. */
export const reminderIsLate = (s: PortalSettings): boolean =>
  s.portal_enabled && (s.move_mode !== 'off' || s.cancel_mode !== 'off') && s.reminder_hours <= s.change_cutoff_hours
