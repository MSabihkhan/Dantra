import { ListSkeleton } from '@/components/shared/states'
import { Skeleton } from '@/components/ui/skeleton'

export function PageSkeleton() {
  return (
    <div>
      <Skeleton className="mb-6 h-7 w-40" />
      <ListSkeleton rows={6} />
    </div>
  )
}
