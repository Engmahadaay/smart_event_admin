import type { ReactNode } from 'react'
import { cn, statusColor, ticketStatusLabel } from '@/lib/utils'

export function Card({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-surface-900 shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function StatCard({
  label,
  value,
  icon,
  trend,
  className,
}: {
  label: string
  value: string | number
  icon: ReactNode
  trend?: string
  className?: string
}) {
  return (
    <Card className={cn('p-4 sm:p-5 relative overflow-hidden group min-w-0', className)}>
      <div className="absolute inset-0 bg-gradient-to-br from-brand-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      <div className="relative flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">{label}</p>
          <p className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-semibold font-display tracking-tight break-words">
            {value}
          </p>
          {trend && <p className="mt-1 text-xs text-brand-600 dark:text-brand-400">{trend}</p>}
        </div>
        <div className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 flex items-center justify-center">
          {icon}
        </div>
      </div>
    </Card>
  )
}

export function Badge({ status, children }: { status: string; children?: ReactNode }) {
  const label =
    children ??
    (status === 'pay_at_venue' ? 'pay at location' : ticketStatusLabel(status))

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-medium capitalize',
        statusColor(status),
      )}
    >
      {label}
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-xl bg-slate-200/80 dark:bg-white/10',
        className,
      )}
    />
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-4 sm:mb-6 flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-semibold font-display tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
          {actions}
        </div>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-white/5 mb-4" />
      <h3 className="font-display font-semibold">{title}</h3>
      {description && (
        <p className="mt-1 text-sm text-slate-500 max-w-sm">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
