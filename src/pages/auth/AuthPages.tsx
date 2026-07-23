import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function LoginPage() {
  const { signIn, isAuthenticated, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!loading && isAuthenticated) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    const { error } = await signIn(email.trim(), password)
    setSubmitting(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success('Welcome back')
    navigate(from, { replace: true })
  }

  return (
    <AuthShell
      title="Admin Sign In"
      subtitle="Manage events, bookings, and platform operations."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@eventtix.com"
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
        />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-brand-700 dark:text-brand-400 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={submitting}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const { resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    const { error } = await resetPassword(email.trim())
    setSubmitting(false)
    if (error) toast.error(error)
    else toast.success('Password reset email sent')
  }

  return (
    <AuthShell title="Forgot Password" subtitle="We'll email you a secure reset link.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button type="submit" className="w-full" loading={submitting}>
          Send reset link
        </Button>
        <Link to="/login" className="block text-center text-sm text-brand-700 dark:text-brand-400">
          Back to login
        </Link>
      </form>
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const { updatePassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters')
      return
    }
    if (password !== confirm) {
      toast.error('Passwords do not match')
      return
    }
    setSubmitting(true)
    const { error } = await updatePassword(password)
    setSubmitting(false)
    if (error) toast.error(error)
    else {
      toast.success('Password updated')
      navigate('/login')
    }
  }

  return (
    <AuthShell title="Reset Password" subtitle="Choose a strong new password.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="New password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Input
          label="Confirm password"
          type="password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <Button type="submit" className="w-full" loading={submitting}>
          Update password
        </Button>
      </form>
    </AuthShell>
  )
}

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen max-w-[100vw] relative flex items-center justify-center p-4 overflow-x-hidden safe-pb">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-brand-200/50 via-surface-50 to-slate-100 dark:from-brand-900/30 dark:via-surface-950 dark:to-surface-950" />
      <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-brand-400/20 blur-3xl" />
      <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-teal-500/10 blur-3xl" />

      <div className="relative w-full max-w-md min-w-0">
        <div className="mb-6 sm:mb-8 text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center font-display text-xl font-bold shadow-xl shadow-brand-600/30">
            E
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">Smart Event</h1>
          <p className="mt-1 text-sm text-slate-500">Ticket Booking Admin</p>
        </div>

        <div className="rounded-2xl sm:rounded-3xl border border-white/60 dark:border-white/10 bg-white/80 dark:bg-surface-900/80 backdrop-blur-xl p-5 sm:p-8 shadow-xl">
          <h2 className="font-display text-lg sm:text-xl font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-slate-500 mb-6">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
