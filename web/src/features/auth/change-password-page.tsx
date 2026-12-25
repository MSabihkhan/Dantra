import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { authKeys } from '@/api/auth'
import { Button } from '@/components/ui/button'
import { AuthCard } from './auth-card'
import { PasswordForm } from './password-form'
import { logout } from './logout'

/** Shown at the first login, or after the owner reset someone's password. */
export default function ChangePasswordPage() {
  const queryClient = useQueryClient()
  return (
    <AuthCard title="Choose your own password" text="The one you were given works only once." busy={false}>
      <PasswordForm
        onDone={() => {
          toast.success('Password saved')
          void queryClient.invalidateQueries({ queryKey: authKeys.me }) // the guard then opens the app
        }}
      />
      <Button variant="ghost" className="mt-2 w-full" onClick={() => void logout()}>
        Sign out
      </Button>
    </AuthCard>
  )
}
