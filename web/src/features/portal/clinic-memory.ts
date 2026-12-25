import type { PortalHome } from '@/api/portal'
import { clinicPhone } from './words'

const KEY = 'dental.portal.clinic'
interface KnownClinic {
  name: string
  phone: string | null
}

/** The clinic's name and phone stay on this phone, so a link that stopped working can still show whom to call. */
export function rememberClinic(home: PortalHome): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name: home.clinic.name, phone: clinicPhone(home) } satisfies KnownClinic))
  } catch {
    // Storage is full or blocked. Nothing else depends on it.
  }
}
export function rememberedClinic(): KnownClinic | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as KnownClinic | null
  } catch {
    return null
  }
}
