import { useState } from 'react'
import { toast } from 'sonner'
import { useDisableTwoStep } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function TwoStepOffSheet({ onClose }: { onClose: () => void }) {
  const disable = useDisableTwoStep()
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState('')

  async function save() {
    if (!password) return setProblem('Write your password.')
    try {
      await disable.mutateAsync({ password })
      toast.success('2-step sign in is off')
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Turn off 2-step sign in"
      description="Anyone who knows your password could then sign in as you."
      footer={
        <Button variant="destructive" disabled={disable.isPending} onClick={() => void save()}>
          Turn off
        </Button>
      }
    >
      <div className="grid gap-3">
        <FormField label="Your password">
          {(field) => (
            <Input {...field} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
        </FormField>
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
