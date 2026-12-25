import { ArrowLeftIcon, CalendarBlankIcon, LinkBreakIcon, WifiSlashIcon } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { errorMessage, hasCode } from '@/api/client'
import type { PortalHome, PortalVisit } from '@/api/portal'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow } from '@/hooks/use-now'
import { useOnline } from '@/hooks/use-online'
import type { DateText } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { rememberClinic, rememberedClinic } from './clinic-memory'
import { ConfirmStep } from './confirm-step'
import { BIG, CallButton, ENTER, type Message, MessageBox, Notice, SlowHint } from './parts'
import { DAYS_AT_ONCE, TimesStep } from './times-step'
import { cameFromLink, useCancel, useHome, useMove, useWithdraw } from './use-portal'
import { VisitCard } from './visit-card'
import { clinicPhone, longDay, longDayTime, visitName, visitOptions } from './words'

/** The patient's own page, opened from a link. No staff code and no login here. */
export default function PortalPage() {
  const home = useHome()
  const { data, error } = home
  useEffect(() => {
    // Take the secret out of the address bar and the browser history.
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname)
    // A newer link opened in this same tab.
    const reload = () => window.location.hash && window.location.reload()
    window.addEventListener('hashchange', reload)
    // Every screen here decides where it starts. The browser would scroll a new message out of view.
    window.history.scrollRestoration = 'manual'
    return () => {
      window.removeEventListener('hashchange', reload)
      window.history.scrollRestoration = 'auto'
    }
  }, [])
  useEffect(() => {
    if (!data) return
    document.title = `My visits, ${data.clinic.name}`
    rememberClinic(data)
  }, [data])

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-base sm:px-6 lg:pt-10">
      {/* Checked before the data: an ended link must not leave old details on screen. */}
      {hasCode(error, 'link_expired') || (!data && hasCode(error, 'invalid')) ? (
        <DeadLink />
      ) : data ? (
        <Portal home={data} />
      ) : error ? (
        <LoadFailed error={error} busy={home.isFetching} onRetry={() => void home.refetch()} />
      ) : (
        <LoadingHome />
      )}
    </main>
  )
}

function DeadLink() {
  const clinic = rememberedClinic()
  return (
    <Notice
      icon={LinkBreakIcon}
      title={cameFromLink ? 'This link does not work any more' : 'Please open your link again'}
      text={
        cameFromLink
          ? 'Look for a newer message from your clinic and open the link in it. Or call the clinic and ask for a new link.'
          : 'This page closes after some time to keep your details safe. Go to the message from your clinic and tap the link in it. If it does not open, call the clinic.'
      }
    >
      {clinic?.phone && <CallButton phone={clinic.phone} name={clinic.name} variant="default" />}
    </Notice>
  )
}

function LoadFailed({ error, busy, onRetry }: { error: unknown; busy: boolean; onRetry: () => void }) {
  const clinic = rememberedClinic()
  const offline = hasCode(error, 'offline')
  return (
    <Notice
      icon={WifiSlashIcon}
      title={offline ? 'No internet' : 'Your visits did not load'}
      text={offline ? 'Check your internet or mobile data. Then try again.' : errorMessage(error)}
    >
      <Button size="lg" className={BIG} disabled={busy} onClick={onRetry}>
        {busy ? 'Trying...' : 'Try again'}
      </Button>
      {clinic?.phone && <CallButton phone={clinic.phone} name={clinic.name} />}
    </Notice>
  )
}

function LoadingHome() {
  return (
    <div role="status" aria-label="Loading your visits" className="grid max-w-lg gap-4">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-3 h-96 rounded-2xl" />
      <SlowHint busy />
    </div>
  )
}

/** Where the patient is. It lives in the browser history, so the phone's back button works. */
type Step = { at: 'times' | 'cancel'; visit: number } | { at: 'move'; visit: number; to: string }

function Portal({ home }: { home: PortalHome }) {
  const step = useLocation().state as Step | null
  const navigate = useNavigate()
  const now = useNow()
  const online = useOnline()
  const move = useMove()
  const cancel = useCancel()
  const withdraw = useWithdraw()
  const [message, setMessage] = useState<Message | null>(null)
  const [openDay, setOpenDay] = useState<DateText | null>(null)
  const [wantedDays, setWantedDays] = useState(DAYS_AT_ONCE)

  const go = (next: Step) => {
    setMessage(null)
    void navigate('/my', { state: next })
  }
  const back = () => void navigate(-1)
  // The patient may press the phone's back button while a change is still being saved, so look where they are now.
  const place = useRef(step?.at)
  useEffect(() => {
    place.current = step?.at
  }, [step])
  const goHome = () => {
    if (place.current) void navigate(place.current === 'move' ? -2 : -1)
  }

  const visit = home.upcoming.find((v) => v.id === step?.visit)
  const options = visit && visitOptions(visit, home.settings, now)
  // A finished or no longer allowed step falls back to the home page.
  const allowed = message?.tone !== 'good' && (step?.at === 'cancel' ? options?.cancel : options?.move)
  const at = visit && allowed ? step!.at : 'home'
  // Forget a step that is not possible any more, or it would jump back on screen if it became possible again.
  const forget = !!step && at === 'home' && message?.tone !== 'good'
  useEffect(() => {
    if (forget) void navigate('/my', { replace: true })
  }, [forget, navigate])
  const asksMove = home.settings.move_mode === 'request'
  const asksCancel = home.settings.cancel_mode === 'request'

  function failed(title: string) {
    return (error: unknown) => setMessage({ tone: 'bad', title, text: errorMessage(error) })
  }
  function confirmMove(id: number, to: string) {
    setMessage(null)
    move.mutate({ id, starts_at: to }, {
      onSuccess: () => {
        setMessage(asksMove
          ? { tone: 'good', title: 'Your request is sent', text: `You asked for ${longDayTime(to)}. The clinic will confirm.` }
          : { tone: 'good', title: 'Your visit is moved', text: `Your new time is ${longDayTime(to)}.` })
        goHome()
      },
      onError: (error) => {
        if (!hasCode(error, 'slot_not_available')) return failed('Your visit was not moved')(error)
        setMessage({ tone: 'bad', title: 'That time was just taken', text: 'Your visit is not changed. Please choose another time.' })
        if (place.current === 'move') back()
      },
    })
  }
  function confirmCancel(visit: PortalVisit) {
    setMessage(null)
    cancel.mutate({ id: visit.id }, {
      onSuccess: () => {
        setMessage(asksCancel
          ? { tone: 'good', title: 'Your request is sent', text: 'You asked to cancel your visit. The clinic will confirm.' }
          : { tone: 'good', title: 'Your visit is cancelled', text: `You do not need to come on ${longDay(visit.starts_at)}.` })
        goHome()
      },
      onError: failed('Your visit was not cancelled'),
    })
  }
  function takeBack(requestId: number) {
    setMessage(null)
    withdraw.mutate(requestId, {
      onSuccess: () => setMessage({ tone: 'good', title: 'Your request is taken back', text: 'Your visit stays as it is.' }),
      onError: failed('Your request was not taken back'),
    })
  }

  const offlineBar = !online && (
    <p role="status" className="mb-4 flex items-center gap-3 rounded-xl bg-muted p-4">
      <WifiSlashIcon className="size-5 shrink-0" aria-hidden />
      No internet. These details may be old.
    </p>
  )

  if (at === 'home') {
    return (
      <div className={ENTER}>
        {offlineBar}
        <Home
          home={home}
          message={message}
          card={(v, main) => (
            <VisitCard
              key={v.id}
              visit={v}
              home={home}
              now={now}
              main={main}
              onMove={() => {
                setOpenDay(null)
                setWantedDays(DAYS_AT_ONCE)
                go({ at: 'times', visit: v.id })
              }}
              onCancel={() => go({ at: 'cancel', visit: v.id })}
              onWithdraw={() => v.request && takeBack(v.request.id)}
              withdrawing={withdraw.isPending && withdraw.variables === v.request?.id}
            />
          )}
        />
      </div>
    )
  }
  if (at === 'times') {
    return (
      <StepScreen
        key="times"
        title="Choose a new time"
        text={`Your time now: ${longDayTime(visit!.starts_at)}, with ${visit!.dentist}.`}
        onBack={back}
        keepScroll={openDay !== null && !message}
        keepFocus={!!message}
      >
        {offlineBar}
        {message && <MessageBox message={message} className="mb-4" />}
        <TimesStep
          visitId={visit!.id}
          phone={visit!.branch_phone ?? clinicPhone(home)}
          branch={visit!.branch}
          openDay={openDay}
          onOpenDay={(day) => {
            setMessage(null)
            setOpenDay(day)
          }}
          showOpenDay={!message}
          wanted={wantedDays}
          onWanted={setWantedDays}
          onPick={(slot) => {
            setOpenDay(slot.starts_at.slice(0, 10))
            go({ at: 'move', visit: visit!.id, to: slot.starts_at })
          }}
        />
      </StepScreen>
    )
  }
  const to = step!.at === 'move' ? step!.to : undefined
  const asks = to ? asksMove : asksCancel
  const title = to
    ? asks ? 'Ask for this new time?' : 'Move to this time?'
    : asks ? 'Ask to cancel this visit?' : 'Cancel this visit?'
  return (
    <StepScreen key={at} title={title} onBack={back}>
      {offlineBar}
      <ConfirmStep
        visit={visit!}
        newStart={to}
        asks={asks}
        busy={move.isPending || cancel.isPending}
        message={message}
        onConfirm={() => (to ? confirmMove(visit!.id, to) : confirmCancel(visit!))}
        onBack={back}
      />
    </StepScreen>
  )
}

interface StepScreenProps {
  title: string
  text?: string
  onBack: () => void
  /** Do not jump to the top, the screen finds its own place. */
  keepScroll?: boolean
  /** A message on the screen has the focus. */
  keepFocus?: boolean
  children: ReactNode
}
function StepScreen({ title, text, onBack, keepScroll = false, keepFocus = false, children }: StepScreenProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const first = useRef({ keepScroll, keepFocus })
  useEffect(() => {
    if (!first.current.keepFocus) heading.current?.focus({ preventScroll: true })
    if (!first.current.keepScroll) window.scrollTo(0, 0)
  }, [])
  return (
    <div className={cn('mx-auto max-w-lg', ENTER)}>
      <Button size="lg" variant="ghost" className="-ml-3 px-3" onClick={() => onBack()}>
        <ArrowLeftIcon aria-hidden />
        Back
      </Button>
      <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-semibold tracking-tight text-balance outline-none">
        {title}
      </h1>
      {text && <p className="mt-1 leading-relaxed text-muted-foreground">{text}</p>}
      <div className="mt-5">{children}</div>
    </div>
  )
}

const PAST_STATUS: Partial<Record<PortalVisit['status'], string>> = {
  completed: 'Done',
  no_show: 'Missed',
  cancelled: 'Cancelled',
}

interface HomeProps {
  home: PortalHome
  message: Message | null
  card: (visit: PortalVisit, main: boolean) => ReactNode
}
function Home({ home, message, card }: HomeProps) {
  const [next, ...later] = home.upcoming
  // Also for each new message: it is at the top.
  // The braces matter: in new browsers scrollTo returns a promise, which an effect must not return.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [message])
  return (
    <>
      <header>
        <p className="text-muted-foreground">{home.clinic.name}</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight break-words">Hello {home.patient}</h1>
      </header>
      {message && <MessageBox message={message} className="mt-5" />}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:items-start lg:gap-12">
        <div className="grid gap-8">
          <section className="grid gap-3">
            <h2 className="text-lg font-semibold">Your next visit</h2>
            {next ? card(next, true) : <NoVisits home={home} />}
          </section>
          {later.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">Later visits</h2>
              {later.map((visit) => card(visit, false))}
            </section>
          )}
        </div>
        {home.past.length > 0 && (
          <section>
            <h2 className="text-lg font-semibold">
              {home.past.some((visit) => visit.status === 'cancelled') ? 'Past and cancelled visits' : 'Past visits'}
            </h2>
            <ul className="mt-1 divide-y">
              {home.past.map((visit) => (
                <li key={visit.id} className="flex items-baseline justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="font-medium">{longDayTime(visit.starts_at)}</p>
                    <p className="text-muted-foreground break-words">
                      {visitName(visit)}, {visit.dentist}
                    </p>
                  </div>
                  <span className="shrink-0 text-muted-foreground">{PAST_STATUS[visit.status]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}

function NoVisits({ home }: { home: PortalHome }) {
  const branches = home.clinic.branches.filter((branch) => branch.phone)
  return (
    <div className="grid gap-4 rounded-2xl border bg-card p-5">
      <CalendarBlankIcon className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-lg font-semibold">You have no visit booked</p>
        <p className="mt-1 leading-relaxed text-muted-foreground">To book a visit, please call the clinic.</p>
      </div>
      {branches.map((branch) => (
        <div key={branch.name} className="grid gap-2">
          {branches.length > 1 && <p>{branch.name}</p>}
          <CallButton phone={branch.phone} name={branch.name} variant={branches.length > 1 ? 'outline' : 'default'} />
        </div>
      ))}
    </div>
  )
}
