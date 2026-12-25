import { InfoIcon } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useId } from 'react'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useMedia } from '@/hooks/use-media'
import { useReadOnly } from '@/hooks/use-read-only'
import { cn } from '@/lib/utils'

/** From here on the settings menu stays beside the section. */
// oxlint-disable-next-line react/only-export-components
export const useSideMenu = () => useMedia('(min-width: 1024px)')

export function Section({ title, about, actions, children }: { title: string; about?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const sideMenu = useSideMenu()
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <PageHeader title={title} subtitle={about} backTo={sideMenu ? undefined : '/settings'} actions={actions} />
      {children}
    </motion.div>
  )
}

/** A calm hint. Not an error. */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm', className)}>
      <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

interface SwitchRowProps {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}
/** The whole row can be tapped. */
export function SwitchRow({ label, hint, checked, disabled, onChange }: SwitchRowProps) {
  const id = useId()
  return (
    <div className="flex min-h-11 items-center gap-4">
      <label htmlFor={id} className="flex-1 cursor-pointer py-1 text-sm">
        <span className="font-medium">{label}</span>
        {hint && (
          <span id={`${id}-hint`} className="block text-muted-foreground">
            {hint}
          </span>
        )}
      </label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-describedby={hint ? `${id}-hint` : undefined} />
    </div>
  )
}

interface SaveBarProps {
  /** Shown only while there is something to save. */
  show: boolean
  busy: boolean
  onSave: () => void
  onUndo: () => void
}
/** Stays in reach of the thumb, above the tab bar. */
export function SaveBar({ show, busy, onSave, onUndo }: SaveBarProps) {
  const readOnly = useReadOnly()
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2 }}
          className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mt-6 grid grid-cols-[auto_1fr] gap-2 rounded-xl border bg-card p-3 shadow-float md:bottom-4 md:flex md:justify-end"
        >
          <Button variant="outline" disabled={busy} onClick={onUndo}>
            Undo
          </Button>
          <Button disabled={busy || readOnly} onClick={onSave}>
            {busy ? 'Saving...' : 'Save changes'}
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export const Muted = ({ children }: { children: ReactNode }) => <span className="text-muted-foreground">{children}</span>
