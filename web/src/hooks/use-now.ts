import { useEffect, useState } from 'react'
import { nowText } from '@/lib/datetime'

/** Karachi time, updated twice a minute. */
export function useNow(): string {
  const [now, setNow] = useState(nowText)
  useEffect(() => {
    const timer = setInterval(() => setNow(nowText()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
