import { useBranches, useChairs, useDentists, useWorkingHours } from '@/api/clinic'
import { type Procedure, type ProcedureInput, useProcedures } from '@/api/jobs'
import { parseMoney } from '@/lib/money'

export const STEPS = ['clinic', 'team', 'hours', 'prices'] as const
export type Step = (typeof STEPS)[number] | 'done'

interface Have { chairs: number; dentists: number; hours: number; procedures: number }
/** The first thing a new clinic still needs. Read from its real data, so it can stop and go on any time. */
export function nextStep({ chairs, dentists, hours, procedures }: Have): Step {
  if (!chairs) return 'clinic'
  if (!dentists) return 'team'
  if (!hours) return 'hours'
  return procedures ? 'done' : 'prices'
}

/** `step` is undefined until everything is loaded. */
export function useSetup() {
  const branches = useBranches()
  const chairs = useChairs()
  const dentists = useDentists()
  const hours = useWorkingHours()
  const procedures = useProcedures(true)
  const queries = [branches, chairs, dentists, hours, procedures]
  const step =
    branches.data && chairs.data && dentists.data && hours.data && procedures.data
      ? nextStep({
          chairs: chairs.data.length,
          dentists: dentists.data.length,
          hours: hours.data.length,
          procedures: procedures.data.length,
        })
      : undefined
  return {
    step,
    error: queries.find((q) => q.data === undefined && q.isError)?.error,
    retry: () => queries.forEach((q) => q.isError && void q.refetch()),
  }
}

type Treatment = Pick<ProcedureInput, 'name' | 'default_sessions' | 'default_minutes'>
const treatment = (name: string, default_sessions: number, default_minutes: number): Treatment => ({ name, default_sessions, default_minutes })
/** Usual treatments. Lengths are a start to change later; prices are always the clinic's own. */
export const TREATMENTS = [
  treatment('Checkup fee', 1, 15),
  treatment('Scaling and polishing', 1, 45),
  treatment('Filling', 1, 45),
  treatment('Root canal', 3, 60),
  treatment('Crown', 2, 60),
  treatment('Tooth extraction', 1, 30),
  treatment('Wisdom tooth removal', 1, 60),
  treatment('Teeth whitening', 1, 60),
  treatment('Denture', 4, 45),
  treatment('Braces adjustment', 1, 30),
]

/** Those with a price become the price list. Names already on the list are left alone. */
export function readPrices(prices: Record<string, string>, existing: Pick<Procedure, 'name'>[]) {
  const have = new Set(existing.map((p) => p.name.toLowerCase()))
  const add: ProcedureInput[] = []
  const wrong: string[] = []
  for (const item of TREATMENTS) {
    const text = prices[item.name]?.trim()
    if (!text || have.has(item.name.toLowerCase())) continue
    const price = parseMoney(text)
    if (price === null || price > 100_000_000) wrong.push(item.name)
    else add.push({ ...item, default_price: price, follow_up_days: null, active: true })
  }
  return { add, wrong }
}
