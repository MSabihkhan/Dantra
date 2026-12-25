import type { ReactNode } from 'react'
import { BorderBeam } from '@/components/ui/border-beam'
import { useMedia } from '@/hooks/use-media'
import { ClinicDay } from './clinic-day'

/**
 * Frame for the login, sign-up and new password screens: a cobalt bar above the form on phones, a panel beside it on
 * wide screens. The lime line around it runs only while we wait for the server.
 */
export function AuthCard({ title, text, busy, children }: { title: string; text?: string; busy: boolean; children: ReactNode }) {
  const wide = useMedia('(min-width: 1024px)')
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <header className="relative overflow-hidden bg-brand px-5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 text-white lg:sticky lg:top-3 lg:order-last lg:m-3 lg:flex lg:h-[calc(100dvh-1.5rem)] lg:flex-col lg:rounded-3xl lg:p-8 xl:p-12">
        <p className="mx-auto flex w-full max-w-md items-center gap-2.5 text-xl font-semibold tracking-tight lg:mx-0 lg:gap-3 lg:text-2xl">
          <Logo />
          Dantra
        </p>
        {wide && (
          <>
            <p className="mt-auto max-w-[20ch] text-3xl leading-[1.1] font-semibold tracking-tight text-balance xl:text-4xl">
              A chair can never be booked twice for the same time.
            </p>
            <ClinicDay />
          </>
        )}
        {busy && <BorderBeam size={160} borderWidth={3} colorTo="var(--highlight)" />}
      </header>
      <main className="grid content-start justify-items-center px-5 pt-8 pb-10 sm:pt-16 lg:content-center lg:px-10 lg:py-10">
        {/* Bigger fields than in the rest of the app, and never under 16px, or an iPhone zooms in. */}
        <div className="w-full max-w-md [--control:3rem] [&_input]:text-base">
          <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
          {text && <p className="mt-2 text-muted-foreground">{text}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  )
}

/** The tooth from public/favicon.svg, turned around to stand on cobalt. */
function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-9 lg:size-11" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-white" />
      <path
        className="fill-brand"
        d="M10.5 7.5c-2.6 0-4 2-4 4.6 0 2.3 1.1 3.6 1.5 6 .4 2.7.6 6.9 2.7 6.9 2.2 0 1.8-5.5 5.3-5.5s3.1 5.5 5.3 5.5c2.1 0 2.3-4.2 2.7-6.9.4-2.4 1.5-3.7 1.5-6 0-2.6-1.4-4.6-4-4.6-2.3 0-3.2 1.2-5.5 1.2s-3.2-1.2-5.5-1.2z"
      />
    </svg>
  )
}
