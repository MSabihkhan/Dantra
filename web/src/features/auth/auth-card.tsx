import type { ReactNode } from 'react'
import { BorderBeam } from '@/components/ui/border-beam'

/** Frame for the login and new password screens. The line of light runs only while we wait for the server. */
export function AuthCard({ title, text, busy, children }: { title: string; text?: string; busy: boolean; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh content-start justify-items-center px-4 pt-[14dvh] pb-10">
      <div className="relative w-full max-w-sm rounded-xl border bg-card p-6 shadow-raised">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {text && <p className="mt-1 text-sm text-muted-foreground">{text}</p>}
        <div className="mt-6">{children}</div>
        {busy && <BorderBeam size={90} />}
      </div>
    </main>
  )
}
