import type { ToothCondition } from '@/api/patients'

export interface Quadrant {
  name: string
  teeth: string[]
}
const range = (quadrant: number, from: number, to: number) =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => `${quadrant}${from + (to > from ? i : -i)}`)

/** FDI numbers as seen when facing the patient: their right side is on the left. */
export const TEETH: Record<'adult' | 'child', Quadrant[]> = {
  adult: [
    { name: 'Upper right', teeth: range(1, 8, 1) },
    { name: 'Upper left', teeth: range(2, 1, 8) },
    { name: 'Lower right', teeth: range(4, 8, 1) },
    { name: 'Lower left', teeth: range(3, 1, 8) },
  ],
  child: [
    { name: 'Upper right', teeth: range(5, 5, 1) },
    { name: 'Upper left', teeth: range(6, 1, 5) },
    { name: 'Lower right', teeth: range(8, 5, 1) },
    { name: 'Lower left', teeth: range(7, 1, 5) },
  ],
}

export const isChildTooth = (tooth: string): boolean => Number(tooth[0]) >= 5

/** `short` fits under a tooth on a small phone. `needsCare` colours it red. */
export const CONDITIONS: Record<ToothCondition, { label: string; short: string; needsCare?: boolean }> = {
  caries: { label: 'Decay', short: 'Decay', needsCare: true },
  filled: { label: 'Filled', short: 'Filled' },
  crown: { label: 'Crown', short: 'Crown' },
  root_canal: { label: 'Root canal done', short: 'RCT' },
  implant: { label: 'Implant', short: 'Impl.' },
  missing: { label: 'Missing', short: 'Gone' },
  fracture: { label: 'Broken', short: 'Broken', needsCare: true },
  mobile: { label: 'Loose', short: 'Loose', needsCare: true },
  other: { label: 'Other', short: 'Other' },
}

export interface ToothWork {
  name: string
  status: 'open' | 'done'
}
/** Reads the API's "Filling (done), Crown (open)". Cancelled work is left out. */
export function parseWork(text?: string | null): ToothWork[] {
  const parts = [...(text ?? '').matchAll(/(.+?) \((open|done|cancelled)\)(?:, |$)/g)]
  return parts.flatMap(([, name, status]) => (status === 'cancelled' ? [] : [{ name, status: status as ToothWork['status'] }]))
}
