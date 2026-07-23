import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Save } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { useAuth } from '@/contexts/AuthContext'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

type Tab = 'general' | 'booking' | 'payment' | 'email' | 'security'

const TABS: { id: Tab; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'booking', label: 'Booking' },
  { id: 'payment', label: 'Payment' },
  { id: 'email', label: 'Email / SMTP' },
  { id: 'security', label: 'Security' },
]

export function SettingsPage() {
  const { isAdmin, user } = useAuth()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('general')
  const [values, setValues] = useState<Record<string, string>>({})

  const { data } = useQuery({
    queryKey: ['site_settings', tab],
    queryFn: async () => {
      const { data, error } = await supabase.from('site_settings').select('*').eq('key', tab).maybeSingle()
      if (error) {
        // Migration not applied yet
        if (/schema cache|does not exist|PGRST205/i.test(error.message)) {
          return null
        }
        throw error
      }
      return data
    },
    retry: false,
  })

  useEffect(() => {
    const next: Record<string, string> = {}
    Object.entries((data?.value as Record<string, unknown>) ?? {}).forEach(([k, v]) => {
      next[k] = String(v ?? '')
    })
    setValues(next)
  }, [data])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsed: Record<string, unknown> = {}
      Object.entries(values).forEach(([k, v]) => {
        if (v === 'true' || v === 'false') parsed[k] = v === 'true'
        else if (v !== '' && !Number.isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(v)) parsed[k] = Number(v)
        else parsed[k] = v
      })
      const { error } = await supabase.from('site_settings').upsert({
        key: tab,
        value: parsed,
        updated_by: user?.id ?? null,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      await logActivity('settings_updated', 'site_settings', undefined, { key: tab })
    },
    onSuccess: () => {
      toast.success('Settings saved')
      qc.invalidateQueries({ queryKey: ['site_settings'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const fields: Record<Tab, { key: string; label: string; type?: string }[]> = {
    general: [
      { key: 'website_name', label: 'Website Name' },
      { key: 'logo_url', label: 'Logo URL' },
      { key: 'favicon_url', label: 'Favicon URL' },
      { key: 'contact_email', label: 'Contact Email', type: 'email' },
      { key: 'phone', label: 'Phone Number' },
      { key: 'address', label: 'Address' },
    ],
    booking: [
      { key: 'booking_deadline_hours', label: 'Booking Deadline (hours)' },
      { key: 'ticket_limit', label: 'Ticket Limit per booking' },
      { key: 'confirmation_enabled', label: 'Booking Confirmation (true/false)' },
    ],
    payment: [
      { key: 'gateway', label: 'Payment Gateway' },
      { key: 'currency', label: 'Currency' },
      { key: 'test_mode', label: 'Test Mode (true/false)' },
      { key: 'public_key', label: 'Public Key' },
      { key: 'secret_key', label: 'Secret Key (server-side only)' },
    ],
    email: [
      { key: 'smtp_host', label: 'SMTP Host' },
      { key: 'smtp_port', label: 'SMTP Port' },
      { key: 'smtp_user', label: 'SMTP User' },
      { key: 'smtp_password', label: 'SMTP Password', type: 'password' },
      { key: 'from_email', label: 'From Email', type: 'email' },
    ],
    security: [
      { key: 'max_login_attempts', label: 'Max Login Attempts' },
      { key: 'session_timeout_minutes', label: 'Session Timeout (minutes)' },
    ],
  }

  return (
    <div>
      <PageHeader title="Settings" description="Admin-only site_settings (does not duplicate website tables)." />

      <div className="grid gap-4 lg:grid-cols-[200px_1fr]">
        <Card className="p-2 h-fit overflow-x-auto">
          <div className="flex lg:flex-col gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`shrink-0 whitespace-nowrap text-left rounded-xl px-3 py-2.5 text-sm transition touch-target lg:min-h-0 lg:w-full ${
                  tab === t.id
                    ? 'bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200'
                    : 'hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-4 sm:p-5 space-y-4 min-w-0">
          {!data && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
              `site_settings` is not available yet. Run `npx supabase db push` to apply
              `admin_panel_extensions` before saving settings.
            </p>
          )}
          {fields[tab].map((f) => (
            <Input
              key={f.key}
              label={f.label}
              type={f.type || 'text'}
              value={values[f.key] ?? ''}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              disabled={!isAdmin}
            />
          ))}
          {isAdmin && (
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              <Save className="h-4 w-4" /> Save settings
            </Button>
          )}
          {!isAdmin && (
            <p className="text-sm text-slate-500">Only admins can change site settings.</p>
          )}
        </Card>
      </div>
    </div>
  )
}
