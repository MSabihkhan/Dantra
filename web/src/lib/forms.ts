import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ApiError, errorMessage } from '@/api/client'

/**
 * Puts the API's field messages under the matching inputs. Returns text to show
 * above the button when the problem is not about a visible field, else null.
 */
export function showFormError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldNames: Path<T>[],
): string | null {
  if (!(error instanceof ApiError) || error.code !== 'invalid') return errorMessage(error)
  let hidden = Object.keys(error.fields).length === 0
  for (const [name, message] of Object.entries(error.fields)) {
    if ((fieldNames as string[]).includes(name)) setError(name as Path<T>, { message })
    else hidden = true
  }
  return hidden ? error.message : null
}

/** Empty text means "not given": the API wants null for that. */
export const orNull = (text?: string | null): string | null => text?.trim() || null
