import { forwardRef, type InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const inputId = id ?? props.name
    return (
      <label className="block space-y-1.5">
        {label && (
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full min-h-11 h-11 sm:h-10 sm:min-h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-900 px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 placeholder:text-slate-400',
            error && 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20',
            className,
          )}
          {...props}
        />
        {error && <span className="text-xs text-rose-500">{error}</span>}
        {hint && !error && <span className="text-xs text-slate-500">{hint}</span>}
      </label>
    )
  },
)
Input.displayName = 'Input'
