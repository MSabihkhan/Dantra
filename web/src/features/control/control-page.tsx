import { MoonIcon, SignOutIcon, SunIcon } from '@phosphor-icons/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorMessage } from '@/api/client'
import {
  type ClinicRow, controlApi, useAdminSession, useClinics, useControlMutation, useSetAdminSession, useSignupSwitch,
} from '@/api/control'
import { DataList } from '@/components/shared/data-list'
import { FormField } from '@/components/shared/form-field'
import { PasswordInput } from '@/components/shared/password-input'
import { EmptyState, ErrorState, InlineError, ListSkeleton, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthCard } from '@/features/auth/auth-card'
import { SwitchRow } from '@/features/settings/parts'
import { formatDay, todayText } from '@/lib/datetime'
import { setTheme, useIsDark } from '@/lib/theme'
import { ClinicSheet } from './clinic-sheet'
import { PlanBadge } from './plan-badge'
import { endsSoon, matches, sortClinics } from './plan'

/** For us, not for clinics: /admin. */
export default function ControlPage() {
  const session = useAdminSession()
  useEffect(() => {
    const before = document.title
    document.title = 'Admin'
    return () => {
      document.title = before
    }
  }, [])
  if (session.isPending) return <main className="mx-auto max-w-5xl p-4"><ListSkeleton /></main>
  if (session.data === undefined) return <ErrorState error={session.error} onRetry={() => void session.refetch()} className="min-h-dvh justify-center" />
  return session.data ? <Panel /> : <AdminLogin />
}

const schema = z.object({
  username: z.string().trim().min(1, 'Write your username.'),
  password: z.string().min(1, 'Write your password.'),
})

function AdminLogin() {
  const setSignedIn = useSetAdminSession()
  const [problem, setProblem] = useState('')
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (values) => {
    setProblem('')
    try {
      await controlApi.login(values)
      setSignedIn(true)
    } catch (error) {
      setProblem(errorMessage(error))
    }
  })
  return (
    <AuthCard title="Admin" text="Only for the Dantra team. Clinics sign in on the normal page." busy={isSubmitting}>
      <form noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
        <FormField label="Username" error={errors.username?.message}>
          {(field) => <Input {...field} {...form.register('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus />}
        </FormField>
        <FormField label="Password" error={errors.password?.message}>
          {(field) => <PasswordInput {...field} {...form.register('password')} autoComplete="current-password" />}
        </FormField>
        <InlineError>{problem}</InlineError>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
    </AuthCard>
  )
}

function Panel() {
  const clinics = useClinics()
  const setSignedIn = useSetAdminSession()
  const dark = useIsDark()

  async function signOut() {
    try {
      await controlApi.logout()
      setSignedIn(false)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-2">
          <p className="flex-1 font-semibold tracking-tight">Dantra admin</p>
          <Button variant="ghost" size="icon" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Light mode' : 'Dark mode'}>
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
          <Button variant="ghost" onClick={() => void signOut()}>
            <SignOutIcon /> Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-6">
        <SignupCard />
        <QueryView query={clinics}>{(rows) => <Clinics rows={rows} />}</QueryView>
      </main>
    </div>
  )
}

function SignupCard() {
  const signup = useSignupSwitch()
  const save = useControlMutation(controlApi.setSignup)
  const open = save.isPending ? save.variables : signup.data?.open
  async function change(next: boolean) {
    try {
      await save.mutateAsync(next)
      toast.success(next ? 'Sign-up is open' : 'Sign-up is closed')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }
  const address = `${window.location.origin}/signup`
  return (
    <section aria-label="Sign-up" className="rounded-xl border bg-card p-4">
      {signup.isError && open === undefined ? (
        <ErrorState error={signup.error} onRetry={() => void signup.refetch()} className="py-4" />
      ) : (
        <SwitchRow
          label="New clinics can sign up"
          hint={open ? 'Anyone with the link can start a free trial.' : 'The sign-up page says it is not open yet.'}
          checked={!!open}
          disabled={open === undefined || save.isPending}
          onChange={(next) => void change(next)}
        />
      )}
      {open && (
        <p className="mt-2 border-t pt-3 text-sm text-muted-foreground">
          Link:{' '}
          <a href={address} target="_blank" rel="noreferrer" className="font-medium wrap-anywhere text-primary underline-offset-4 hover:underline">
            {address}
          </a>
        </p>
      )}
    </section>
  )
}

function Clinics({ rows }: { rows: ClinicRow[] }) {
  const today = todayText()
  const [text, setText] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)
  const found = sortClinics(rows.filter((c) => matches(c, text)), today)
  const toCall = rows.filter((c) => c.status === 'grace' || endsSoon(c, today)).length
  const ended = rows.filter((c) => c.status === 'read_only').length
  const opened = rows.find((c) => c.id === openId)
  const until = (c: ClinicRow) => (c.paid_until ? formatDay(c.paid_until) : 'No end date')

  return (
    <section aria-label="Clinics" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Clinics</h1>
          <p className="text-sm text-muted-foreground">
            {rows.length} in all, {toCall} ending soon, {ended} ended
          </p>
        </div>
        {rows.length > 0 && (
          <Input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search clinics" placeholder="Name, owner or phone" className="w-full sm:w-64" />
        )}
      </div>
      {found.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? 'No clinics yet' : 'No clinic matches'}
          text={rows.length === 0 ? 'Open sign-up and send a clinic the link. It shows up here.' : 'Try another name or number.'}
        />
      ) : (
        <DataList
          label="Clinics"
          rows={found}
          rowKey={(c) => c.id}
          onOpen={(c) => setOpenId(c.id)}
          columns={[
            { header: 'Clinic', className: 'wrap-anywhere', cell: (c) => <span className="font-medium">{c.name}</span> },
            { header: 'Owner', className: 'wrap-anywhere', cell: (c) => c.owner ?? '-' },
            { header: 'Plan', cell: (c) => <span className="capitalize">{c.tier}</span> },
            { header: 'Until', cell: until },
            { header: 'Status', cell: (c) => <PlanBadge clinic={c} /> },
          ]}
          phoneRow={(c) => (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium wrap-anywhere">{c.name}</p>
                <p className="text-sm text-muted-foreground wrap-anywhere">
                  <span className="capitalize">{c.tier}</span>, {until(c)}
                </p>
              </div>
              <PlanBadge clinic={c} />
            </div>
          )}
        />
      )}
      {opened && <ClinicSheet key={opened.id} clinic={opened} onClose={() => setOpenId(null)} />}
    </section>
  )
}
