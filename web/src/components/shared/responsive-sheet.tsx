import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { useIsPhone } from '@/hooks/use-media'
import { cn } from '@/lib/utils'

interface ResponsiveSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  /** One short line under the title. */
  description?: ReactNode
  /** Desktop only: a centred dialog, or a panel on the right for longer content. */
  desktop?: 'dialog' | 'side'
  /** Buttons that stay visible while the content scrolls. */
  footer?: ReactNode
  children: ReactNode
}

/** Drawer from the bottom on phones, dialog or side panel on a computer. */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  desktop = 'dialog',
  footer,
  children,
}: ResponsiveSheetProps) {
  const isPhone = useIsPhone()
  // Radix warns when a dialog has no description; undefined says it is on purpose.
  const describedBy = description ? {} : { 'aria-describedby': undefined }
  const body = <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 md:px-5">{children}</div>
  const foot = footer && (
    <div className="flex shrink-0 flex-col gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:flex-row md:justify-end md:px-5">
      {footer}
    </div>
  )

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          {...describedBy}
          tabIndex={-1}
          className="outline-none"
          // Focus the drawer itself: screen readers follow, and the keyboard does not pop up.
          onOpenAutoFocus={(e) => (e.currentTarget as HTMLElement).focus()}
        >
          <DrawerHeader className="shrink-0 pt-3 pb-3 text-left!">
            <DrawerTitle>{title}</DrawerTitle>
            {description && <DrawerDescription>{description}</DrawerDescription>}
          </DrawerHeader>
          {body}
          {foot || <div className="h-[env(safe-area-inset-bottom)] shrink-0" />}
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...describedBy}
        className={cn(
          'flex flex-col gap-0 p-0',
          desktop === 'dialog' && 'max-h-[86dvh] sm:max-w-md',
          desktop === 'side' &&
            'top-0 right-0 left-auto h-dvh max-w-[440px] translate-x-0 translate-y-0 rounded-none rounded-l-xl sm:max-w-[440px] data-open:slide-in-from-right-8 data-open:zoom-in-100 data-closed:slide-out-to-right-8 data-closed:zoom-out-100',
        )}
      >
        <DialogHeader className="shrink-0 gap-1 px-5 pt-5 pr-14 pb-4">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {body}
        {foot}
      </DialogContent>
    </Dialog>
  )
}
