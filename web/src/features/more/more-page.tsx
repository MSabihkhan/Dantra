import { CaretRightIcon, type Icon, KeyIcon, ShieldCheckIcon, SignOutIcon } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { moreNav } from '@/app/nav'
import { Segmented } from '@/components/shared/choices'
import { PageHeader } from '@/components/shared/page-header'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { PasswordForm } from '@/features/auth/password-form'
import { logout } from '@/features/auth/logout'
import { setTheme, useTheme } from '@/lib/theme'
import { TwoStepOffSheet } from './two-step-off-sheet'
import { TwoStepSheet } from './two-step-sheet'

const ROLE_NAMES = { owner: 'Owner', dentist: 'Dentist', receptionist: 'Receptionist' }
const ROW =
  'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted'

export default function MorePage() {
  const me = useMe()
  const theme = useTheme()
  const [sheet, setSheet] = useState<'password' | 'two-step' | null>(null)
  const close = () => setSheet(null)

  return (
    <div className="max-w-xl">
      <PageHeader title={me.full_name} subtitle={`${ROLE_NAMES[me.role]} at ${me.clinic.name}`} />

      <nav aria-label="More pages" className="mb-6 md:hidden">
        <Group>
          {moreNav(me.role).map(({ to, label, icon }) => (
            <li key={to}>
              <Link to={to} className={ROW}>
                <RowContent icon={icon} label={label} />
              </Link>
            </li>
          ))}
        </Group>
      </nav>

      <h2 className="mb-2 text-sm font-medium text-muted-foreground">Your account</h2>
      <Group>
        <li>
          <button type="button" className={ROW} onClick={() => setSheet('password')}>
            <RowContent icon={KeyIcon} label="Change password" />
          </button>
        </li>
        <li>
          <button type="button" className={ROW} onClick={() => setSheet('two-step')}>
            <RowContent icon={ShieldCheckIcon} label="2-step sign in" value={me.two_step_enabled ? 'On' : 'Off'} />
          </button>
        </li>
        <li>
          <button type="button" className={ROW} onClick={() => void logout()}>
            <SignOutIcon className="size-5 text-muted-foreground" aria-hidden />
            Sign out
          </button>
        </li>
      </Group>

      <h2 className="mt-6 mb-2 text-sm font-medium text-muted-foreground">Colors on this device</h2>
      <Segmented
        label="Colors on this device"
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'device', label: 'Same as device' },
        ]}
        className="flex"
      />

      <ResponsiveSheet
        open={sheet === 'password'}
        onOpenChange={(open) => !open && close()}
        title="Change password"
        description="You will be signed out on your other devices."
      >
        <PasswordForm
          onDone={() => {
            toast.success('Password saved')
            close()
          }}
        />
      </ResponsiveSheet>
      {sheet === 'two-step' && (me.two_step_enabled ? <TwoStepOffSheet onClose={close} /> : <TwoStepSheet onClose={close} />)}
    </div>
  )
}

const Group = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y overflow-hidden rounded-lg border bg-card empty:hidden">{children}</ul>
)

function RowContent({ icon: IconPart, label, value }: { icon: Icon; label: string; value?: string }) {
  return (
    <>
      <IconPart className="size-5 text-muted-foreground" aria-hidden />
      <span className="flex-1">{label}</span>
      {value && <span className="font-normal text-muted-foreground">{value}</span>}
      <CaretRightIcon className="size-4 text-muted-foreground" aria-hidden />
    </>
  )
}
