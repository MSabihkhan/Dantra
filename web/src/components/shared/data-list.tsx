import type { ReactNode } from 'react'
import { useIsPhone } from '@/hooks/use-media'
import { cn } from '@/lib/utils'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  /** Numbers and money go right. */
  align?: 'right'
  className?: string
}

interface DataListProps<T> {
  /** Says what the list is, for screen readers. */
  label: string
  rows: T[]
  rowKey: (row: T) => string | number
  columns: Column<T>[]
  /** What one row looks like on a phone. */
  phoneRow: (row: T) => ReactNode
  /** Makes the whole row tappable. Do not put other buttons in the row then. */
  onOpen?: (row: T) => void
}

/** Table on a computer, simple rows on a phone. */
export function DataList<T>({ label, rows, rowKey, columns, phoneRow, onOpen }: DataListProps<T>) {
  const isPhone = useIsPhone()
  if (isPhone) {
    return (
      <ul aria-label={label} className="-mx-4 divide-y border-y bg-card">
        {rows.map((row) => (
          <li key={rowKey(row)}>
            {onOpen ? (
              <button
                type="button"
                onClick={() => onOpen(row)}
                className="block min-h-14 w-full px-4 py-3 text-left transition-colors active:bg-muted"
              >
                {phoneRow(row)}
              </button>
            ) : (
              <div className="min-h-14 px-4 py-3">{phoneRow(row)}</div>
            )}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table aria-label={label} className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            {columns.map((c) => (
              <th key={c.header} scope="col" className={cn('px-4 py-2.5 font-medium', c.align === 'right' && 'text-right')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              tabIndex={onOpen ? 0 : undefined}
              onClick={onOpen && (() => onOpen(row))}
              onKeyDown={
                onOpen &&
                ((e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(row)
                })
              }
              className={cn(
                onOpen &&
                  'cursor-pointer transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent',
              )}
            >
              {columns.map((c) => (
                <td
                  key={c.header}
                  className={cn('px-4 py-3 align-top', c.align === 'right' && 'text-right tabular-nums', c.className)}
                >
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
