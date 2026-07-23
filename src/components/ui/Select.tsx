import { forwardRef, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: { value: string; label: string }[]
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, options, id, ...props }, ref) => (
    <label className="block space-y-1.5">
      {label && <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>}
      <select
        ref={ref}
        id={id ?? props.name}
        className={cn(
          'w-full min-h-11 h-11 sm:h-10 sm:min-h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-900 px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20',
          error && 'border-rose-400',
          className,
        )}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-rose-500">{error}</span>}
    </label>
  ),
)
Select.displayName = 'Select'

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, id, ...props }, ref) => (
    <label className="block space-y-1.5">
      {label && <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>}
      <textarea
        ref={ref}
        id={id ?? props.name}
        className={cn(
          'w-full min-h-24 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-900 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20',
          error && 'border-rose-400',
          className,
        )}
        {...props}
      />
      {error && <span className="text-xs text-rose-500">{error}</span>}
    </label>
  ),
)
Textarea.displayName = 'Textarea'
