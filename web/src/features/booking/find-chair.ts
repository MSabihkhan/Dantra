import { type SlotCheck, scheduleApi } from '@/api/schedule'

/**
 * For a time that did not come from the free list (a walk-in, or a time typed in):
 * the best chair, or null when every chair is taken. Other problems, like a busy
 * dentist, are left to the booking itself, which explains them.
 */
export async function findChair(slot: Omit<SlotCheck, 'chair_id'>, chairIds: number[]): Promise<number | null> {
  const checked = await Promise.all(
    chairIds.map(async (chair_id) => ({ chair_id, problems: await scheduleApi.check({ ...slot, chair_id }) })),
  )
  const open = checked.filter(({ problems }) => problems.every((p) => p.problem !== 'chair_busy'))
  open.sort((a, b) => a.problems.length - b.problems.length)
  return open[0]?.chair_id ?? null
}
