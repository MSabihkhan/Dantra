import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useEnableTwoStep, useStartTwoStep } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { ErrorState, InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'

/** Mount it only while it is open: each opening asks the server for a new secret. */
export function TwoStepSheet({ onClose }: { onClose: () => void }) {
  const { mutate: start, data: setup, error: startError } = useStartTwoStep()
  const enable = useEnableTwoStep()
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState('')
  useEffect(() => start(), [start])

  async function save() {
    if (!/^\d{6}$/.test(code)) return setProblem('Write the 6 numbers from the app.')
    try {
      await enable.mutateAsync({ code })
      toast.success('2-step sign in is on')
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Turn on 2-step sign in"
      description="After your password, you also type a code from your phone."
      footer={
        <Button disabled={!setup || enable.isPending} onClick={() => void save()}>
          {enable.isPending ? 'Checking...' : 'Turn on'}
        </Button>
      }
    >
      {startError ? (
        <ErrorState error={startError} onRetry={() => start()} />
      ) : (
        <ol className="grid gap-5 text-sm">
          <li>
            <p className="font-medium">1. Install a code app</p>
            <p className="text-muted-foreground">Google Authenticator or Microsoft Authenticator.</p>
          </li>
          <li>
            <p className="font-medium">2. Add this account in the app</p>
            {setup ? (
              <div className="mt-3 grid justify-items-start gap-3">
                {/* Always dark on light: scanners cannot read it the other way round. */}
                <div className="rounded-lg border bg-white p-3">
                  <QRCodeSVG value={setup.otpauth_url} size={152} bgColor="#ffffff" fgColor="#14182b" title="2-step QR code" />
                </div>
                <Button asChild variant="outline" className="md:hidden">
                  <a href={setup.otpauth_url}>Open in the app on this phone</a>
                </Button>
                <p className="text-muted-foreground">
                  Or type this key: <span className="font-mono break-all text-foreground select-all">{setup.secret}</span>
                </p>
              </div>
            ) : (
              <Skeleton className="mt-3 size-44" />
            )}
          </li>
          <li className="grid gap-3">
            <FormField label="3. Type the 6-digit code from the app">
              {(field) => (
                <Input
                  {...field}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="font-mono tracking-[0.3em]"
                  value={code}
                  onChange={(e) => setCode(e.target.value.trim())}
                />
              )}
            </FormField>
            <InlineError>{problem}</InlineError>
          </li>
        </ol>
      )}
    </ResponsiveSheet>
  )
}
