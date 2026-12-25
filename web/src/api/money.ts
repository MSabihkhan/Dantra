import { useQuery } from '@tanstack/react-query'
import { http } from './client'
import { useApiMutation } from './hooks'
import type { VisitStatus } from './schedule'

export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'mobile_wallet'
export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  mobile_wallet: 'Mobile wallet',
}
export type ExpenseCategory = 'lab' | 'material' | 'salary' | 'rent' | 'utility' | 'equipment' | 'other'
export const EXPENSE_CATEGORIES: Record<ExpenseCategory, string> = {
  lab: 'Lab',
  material: 'Materials',
  salary: 'Salary',
  rent: 'Rent',
  utility: 'Bills',
  equipment: 'Equipment',
  other: 'Other',
}

export interface Payment {
  id: number
  receipt_no: number | string
  patient_id: number
  patient: string
  procedure: string
  /** Negative = refund. */
  amount: number
  method: PaymentMethod
  paid_at: string
  voided: boolean
  void_reason?: string | null
}
export interface Receipt {
  receipt_no: number | string
  paid_at: string
  patient: string
  clinic: string
  method: PaymentMethod
  lines: { procedure: string; tooth?: string | null; amount: number; balance: number }[]
  total: number
}
export interface PaymentInput {
  branch_id: number
  method: PaymentMethod
  reference?: string | null
  request_key: string
  lines: { job_id: number; amount: number }[]
}
export interface RefundInput { branch_id: number; job_id: number; amount: number; method: PaymentMethod; reason: string; request_key: string }
export interface Due { patient_id: number; full_name: string; phone: string; owed: number }
export interface Expense {
  id: number
  category: ExpenseCategory
  description?: string | null
  amount: number
  method: PaymentMethod
}
export interface ExpenseInput extends Omit<Expense, 'id'> { branch_id: number; spent_on: string }
export interface Closing { expected_cash: number; counted_cash: number; difference: number }
export interface ClosingInput { branch_id: number; day: string; opening_cash: number; counted_cash: number; note?: string | null }
export interface DailyReport {
  money: { method: PaymentMethod; money_in: number; money_out: number; net: number }[]
  visits: { status: VisitStatus; visits: number }[]
  closing?: Closing | null
}
export interface MonthlyRow { month: string; income: number; expense: number; profit: number }

/** One per opened sheet: if the connection drops and staff press save again, the money is not taken twice. */
export const newRequestKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')

export const moneyApi = {
  takePayment: (body: PaymentInput) => http.post<Receipt>('/payments', body),
  receipt: (receiptNo: number | string) => http.get<Receipt>(`/receipts/${receiptNo}`),
  payments: (branchId: number, day: string) => http.get<Payment[]>('/payments', { branch_id: branchId, day }),
  voidPayment: ({ id, reason }: { id: number; reason: string }) => http.post<void>(`/payments/${id}/void`, { reason }),
  refund: (body: RefundInput) => http.post<Receipt>('/refunds', body),
  dues: () => http.get<Due[]>('/dues'),
  expenses: (branchId: number, day: string) => http.get<Expense[]>('/expenses', { branch_id: branchId, day }),
  createExpense: (body: ExpenseInput) => http.post<{ id: number }>('/expenses', body),
  daily: (branchId: number, day: string) => http.get<DailyReport>('/reports/daily', { branch_id: branchId, day }),
  closeCash: (body: ClosingInput) => http.post<Closing>('/cash-closings', body),
  monthly: () => http.get<MonthlyRow[]>('/reports/monthly'),
}

export const moneyKeys = {
  receipt: (receiptNo: number | string) => ['receipts', String(receiptNo)] as const,
  payments: (branchId: number, day: string) => ['payments', branchId, day] as const,
  dues: ['dues'] as const,
  expenses: (branchId: number, day: string) => ['expenses', branchId, day] as const,
  daily: (branchId: number, day: string) => ['reports', 'daily', branchId, day] as const,
  monthly: ['reports', 'monthly'] as const,
}

export const useReceipt = (receiptNo?: number | string) =>
  useQuery({
    queryKey: moneyKeys.receipt(receiptNo!),
    queryFn: () => moneyApi.receipt(receiptNo!),
    enabled: receiptNo !== undefined,
  })
export const usePayments = (branchId: number, day: string) =>
  useQuery({ queryKey: moneyKeys.payments(branchId, day), queryFn: () => moneyApi.payments(branchId, day) })
export const useDues = () => useQuery({ queryKey: moneyKeys.dues, queryFn: moneyApi.dues })
export const useExpenses = (branchId: number, day: string) =>
  useQuery({ queryKey: moneyKeys.expenses(branchId, day), queryFn: () => moneyApi.expenses(branchId, day) })
export const useDailyReport = (branchId: number, day: string) =>
  useQuery({ queryKey: moneyKeys.daily(branchId, day), queryFn: () => moneyApi.daily(branchId, day) })
export const useMonthlyReport = () => useQuery({ queryKey: moneyKeys.monthly, queryFn: moneyApi.monthly })

export const useTakePayment = () => useApiMutation(moneyApi.takePayment)
export const useVoidPayment = () => useApiMutation(moneyApi.voidPayment)
export const useRefund = () => useApiMutation(moneyApi.refund)
export const useCreateExpense = () => useApiMutation(moneyApi.createExpense)
export const useCloseCash = () => useApiMutation(moneyApi.closeCash)
