import { CheckIcon, CopyIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { FormField } from '@/components/shared/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { makePassword } from './passwords'

interface TemporaryPasswordProps {
  value: string
  onChange: (password: string) => void
  error?: string
}
/** Plain text on purpose: the owner has to tell it to someone. */
export function TemporaryPassword({ value, onChange, error }: TemporaryPasswordProps) {
  return (
    <FormField label="Temporary password" error={error} hint="At least 10 characters. They choose their own when they first sign in.">
      {(field) => (
        <div className="flex flex-col gap-2 min-[400px]:flex-row">
          <Input
            {...field}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="font-mono"
          />
          <Button type="button" variant="outline" onClick={() => onChange(makePassword())}>
            Make one for me
          </Button>
        </div>
      )}
    </FormField>
  )
}

/** The only time the password is on screen after saving. */
export function SignInDetails({ name, username, password }: { name: string; username?: string | null; password: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/login\nUsername: ${username ?? ''}\nPassword: ${password}`)
      setCopied(true)
    } catch {
      toast.error('Could not copy. Write it down instead.')
    }
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        Give these to {name} now. <span className="font-medium">The password will not be shown again.</span>
      </p>
      <dl className="divide-y rounded-lg border bg-card text-sm">
        <Detail label="Web address" value={`${window.location.host}/login`} />
        {username && <Detail label="Username" value={username} />}
        <Detail label="Temporary password" value={password} />
      </dl>
      <Button variant="outline" onClick={() => void copy()}>
        {copied ? <CheckIcon className="text-primary" /> : <CopyIcon />}
        {copied ? 'Copied' : 'Copy all'}
      </Button>
      <p className="text-sm text-muted-foreground">They will be asked to choose their own password when they sign in.</p>
    </div>
  )
}

const Detail = ({ label, value }: { label: string; value: string }) => (
  <div className="px-3 py-2.5">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-mono text-base break-all select-all">{value}</dd>
  </div>
)
