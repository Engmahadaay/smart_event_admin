import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { EmptyState } from './Card'

export interface Column<T> {
  key: string
  header: string
  className?: string
  /** Hide this column in the mobile card secondary rows (still shown on md+) */
  mobileHidden?: boolean
  render: (row: T) => ReactNode
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  rowKey: (row: T) => string
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading,
  emptyTitle = 'No records found',
  emptyDescription,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="space-y-2 p-3 sm:p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 sm:h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
        ))}
      </div>
    )
  }

  if (!data.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  const mobileColumns = columns.filter((c) => !c.mobileHidden)

  return (
    <>
      {/* Mobile: stacked cards — no horizontal page scroll */}
      <div className="space-y-3 p-3 md:hidden">
        {data.map((row) => (
          <article
            key={rowKey(row)}
            className="rounded-2xl border border-slate-100 dark:border-white/5 bg-slate-50/60 dark:bg-white/[0.02] p-3.5"
          >
            <dl className="space-y-2.5">
              {mobileColumns.map((col) => (
                <div key={col.key} className="flex items-start justify-between gap-3 text-sm">
                  <dt className="shrink-0 max-w-[40%] text-slate-500 pt-0.5">{col.header}</dt>
                  <dd className={cn('min-w-0 text-right [&>div]:justify-end [&>div]:flex-wrap', col.className)}>
                    {col.render(row)}
                  </dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>

      {/* Tablet/desktop table */}
      <div className="hidden md:block overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 dark:border-white/5 text-slate-500">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn('px-3 lg:px-4 py-3 font-medium whitespace-nowrap', col.className)}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                className="border-b border-slate-50 dark:border-white/[0.03] hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
              >
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-3 lg:px-4 py-3 align-middle', col.className)}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
