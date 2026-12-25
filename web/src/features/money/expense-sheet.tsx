import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage, hasCode } from '@/api/client'
import { EXPENSE_CATEGORIES, type ExpenseCategory, type PaymentMethod, useCreateExpense } from '@/api/money'
import { useBranch } from '@/app/branch'
import { DatePicker } from '@/components/shared/date-time'
import { FormField, NativeSelect } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { todayText } from '@/lib/datetime'
import { orNull } from '@/lib/forms'
import { formatMoney, parseMoney } from '@/lib/money'
import { MethodField } from './method-field'

/** Mount it only while it is open. */
export function ExpenseSheet({ startDay, onClose }: { startDay: string; onClose: () => void }) {
  const { branch } = useBranch()
  const create = useCreateExpense()
  const [category, setCategory] = useState<ExpenseCategory | ''>('')
  const [text, setText] = useState('')
  const [description, setDescription] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [day, setDay] = useState(startDay)
  const [tried, setTried] = useState(false)
  const [problem, setProblem] = useState('')
  const amount = parseMoney(text)

  async function save() {
    setTried(true)
    if (!amount || !category) return
    setProblem('')
    try {
      await create.mutateAsync({ branch_id: branch.id, category, amount, method, description: orNull(description), spent_on: day })
      toast.success(`${formatMoney(amount)} saved`)
      onClose()
    } catch (error) {
      setProblem(
        hasCode(error, 'day_closed') ? 'The cash of that day is already closed. Choose another way of paying or another day.' : errorMessage(error),
      )
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add expense"
      description={`Money the clinic spent. ${branch.name}`}
      footer={
        <Button disabled={create.isPending} onClick={() => void save()}>
          {create.isPending ? 'Saving...' : amount ? `Save ${formatMoney(amount)}` : 'Save expense'}
        </Button>
      }
    >
      <div className="grid gap-4">
        <FormField label="Amount in Rs" error={tried && !amount ? 'Write a whole amount.' : undefined}>
          {(field) => <Input {...field} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} />}
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Spent on" error={tried && !category ? 'Choose one.' : undefined}>
            {(field) => (
              <NativeSelect {...field} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                <option value="" disabled>
                  Choose
                </option>
                {Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <FormField label="Day">
            {(field) => <DatePicker {...field} value={day} onChange={setDay} max={todayText()} nearNames className="min-w-0" />}
          </FormField>
        </div>
        <FormField label="Details" optional>
          {(field) => (
            <Input {...field} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="For example: gloves and masks" />
          )}
        </FormField>
        <MethodField label="How was it paid?" value={method} onChange={setMethod} />
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
