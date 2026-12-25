const STEP = 15
const MAX = 240

/** Handlers for a Stepper that changes a visit's length in quarter hours. */
export const stepMinutes = (minutes: number, set: (minutes: number) => void) => ({
  onLess: minutes > STEP ? () => set(Math.max(STEP, minutes - STEP)) : undefined,
  onMore: minutes < MAX ? () => set(Math.min(MAX, minutes + STEP)) : undefined,
})
