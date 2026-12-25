import { toast } from 'sonner'
import { authApi } from '@/api/auth'
import { errorMessage, hasCode } from '@/api/client'

/** Signs out, then loads the app fresh so no patient data stays in memory for the next person. */
export async function logout() {
  try {
    await authApi.logout()
  } catch (error) {
    if (!hasCode(error, 'not_logged_in')) {
      toast.error(errorMessage(error))
      return
    }
  }
  window.location.replace('/')
}
