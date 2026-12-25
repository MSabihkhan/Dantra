import { CaretLeftIcon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'

interface PageHeaderProps {
  title: string
  subtitle?: ReactNode
  /** Where Back goes when there is no earlier page in this tab. Leave out for main tabs. */
  backTo?: string
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, backTo, actions }: PageHeaderProps) {
  const navigate = useNavigate()
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(backTo!, { replace: true }))
  return (
    <header className="mb-4 flex items-center gap-2 md:mb-5">
      {backTo && (
        <Button variant="ghost" size="icon" className="-ml-3 md:-ml-2" onClick={goBack} aria-label="Back">
          <CaretLeftIcon weight="bold" />
        </Button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <div className="text-sm text-muted-foreground">{subtitle}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}
