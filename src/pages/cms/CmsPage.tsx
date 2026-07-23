import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Trash2, Save } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { formatDate } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select, Textarea } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Card'
import type { ContactMessage, Faq, Sponsor, SponsorTier } from '@/types/database'

type Tab = 'hero' | 'about' | 'banner' | 'footer' | 'social' | 'faqs' | 'sponsors' | 'contact'

export function CmsPage() {
  const { canWrite, isAdmin, user } = useAuth()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('hero')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [faqOpen, setFaqOpen] = useState(false)
  const [sponsorOpen, setSponsorOpen] = useState(false)
  const [faqForm, setFaqForm] = useState({ question: '', answer: '' })
  const [sponsorForm, setSponsorForm] = useState({
    name: '',
    logo_url: '',
    website: '',
    tier: 'silver' as SponsorTier,
  })

  const settingKey =
    tab === 'hero' ? 'cms_hero'
      : tab === 'about' ? 'cms_about'
        : tab === 'banner' ? 'cms_banner'
          : tab === 'footer' ? 'cms_footer'
            : tab === 'social' ? 'cms_social'
              : null

  const { data: setting } = useQuery({
    queryKey: ['site_settings', settingKey],
    enabled: !!settingKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('site_settings').select('*').eq('key', settingKey!).maybeSingle()
      if (error) throw error
      return data
    },
  })

  useEffect(() => {
    if (!setting?.value) {
      setDraft({})
      return
    }
    const next: Record<string, string> = {}
    Object.entries(setting.value as Record<string, unknown>).forEach(([k, v]) => {
      next[k] = String(v ?? '')
    })
    setDraft(next)
  }, [setting])

  const { data: faqs = [] } = useQuery({
    queryKey: ['faqs'],
    queryFn: async () => {
      const { data } = await supabase.from('faqs').select('*').order('sort_order')
      return (data ?? []) as Faq[]
    },
  })

  const { data: sponsors = [] } = useQuery({
    queryKey: ['sponsors'],
    queryFn: async () => {
      const { data } = await supabase.from('sponsors').select('*').order('sort_order')
      return (data ?? []) as Sponsor[]
    },
  })

  const { data: contacts = [] } = useQuery({
    queryKey: ['contact_messages'],
    enabled: tab === 'contact',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contact_messages')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as ContactMessage[]
    },
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!settingKey) return
      const { error } = await supabase.from('site_settings').upsert({
        key: settingKey,
        value: draft,
        updated_by: user?.id ?? null,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      await logActivity('cms_updated', 'site_settings', undefined, { key: settingKey })
    },
    onSuccess: () => {
      toast.success('CMS section saved')
      qc.invalidateQueries({ queryKey: ['site_settings'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const faqMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('faqs').insert({
        question: faqForm.question,
        answer: faqForm.answer,
        sort_order: faqs.length + 1,
        is_active: true,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('FAQ added')
      qc.invalidateQueries({ queryKey: ['faqs'] })
      setFaqOpen(false)
      setFaqForm({ question: '', answer: '' })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const sponsorMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('sponsors').insert({
        name: sponsorForm.name,
        logo_url: sponsorForm.logo_url || null,
        website: sponsorForm.website || null,
        tier: sponsorForm.tier,
        sort_order: sponsors.length + 1,
        is_active: true,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Sponsor added')
      qc.invalidateQueries({ queryKey: ['sponsors'] })
      setSponsorOpen(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const tabs: { id: Tab; label: string }[] = [
    { id: 'banner', label: 'Homepage Banner' },
    { id: 'hero', label: 'Hero' },
    { id: 'about', label: 'About' },
    { id: 'faqs', label: 'FAQs' },
    { id: 'sponsors', label: 'Sponsors' },
    { id: 'contact', label: 'Contact Messages' },
    { id: 'footer', label: 'Footer' },
    { id: 'social', label: 'Social Links' },
  ]

  return (
    <div>
      <PageHeader
        title="Website CMS"
        description="FAQs, sponsors, and contact use shared website tables. Hero/footer live in site_settings."
      />

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <Card className="p-2 h-fit overflow-x-auto">
          <div className="flex lg:flex-col gap-1">
            {tabs.map((t) => (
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

        <Card className="p-4 sm:p-5 min-w-0">
          {tab === 'faqs' ? (
            <div>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center mb-4">
                <h3 className="font-display font-semibold">FAQs</h3>
                {canWrite && (
                  <Button size="sm" className="w-full sm:w-auto" onClick={() => setFaqOpen(true)}>
                    <Plus className="h-4 w-4" /> Add FAQ
                  </Button>
                )}
              </div>
              <div className="space-y-3">
                {faqs.map((f) => (
                  <div key={f.id} className="rounded-xl border border-slate-100 dark:border-white/5 p-3">
                    <div className="flex justify-between gap-2">
                      <p className="font-medium">{f.question}</p>
                      <Badge status={f.is_active ? 'active' : 'suspended'}>{f.is_active ? 'Active' : 'Off'}</Badge>
                    </div>
                    <p className="text-sm text-slate-500 mt-1">{f.answer}</p>
                    {canWrite && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-2"
                        onClick={async () => {
                          await supabase.from('faqs').delete().eq('id', f.id)
                          qc.invalidateQueries({ queryKey: ['faqs'] })
                          toast.success('FAQ deleted')
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'sponsors' ? (
            <div>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center mb-4">
                <h3 className="font-display font-semibold">Sponsors</h3>
                {canWrite && (
                  <Button size="sm" className="w-full sm:w-auto" onClick={() => setSponsorOpen(true)}>
                    <Plus className="h-4 w-4" /> Add Sponsor
                  </Button>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {sponsors.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-100 dark:border-white/5 p-3 flex justify-between">
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-slate-500 capitalize">{s.tier} · {s.website || '—'}</p>
                    </div>
                    {canWrite && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await supabase.from('sponsors').delete().eq('id', s.id)
                          qc.invalidateQueries({ queryKey: ['sponsors'] })
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'contact' ? (
            <div className="space-y-3">
              <h3 className="font-display font-semibold mb-2">Contact Messages</h3>
              {contacts.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-100 dark:border-white/5 p-3">
                  <div className="flex justify-between gap-2">
                    <p className="font-medium">{c.subject}</p>
                    <span className="text-xs text-slate-500">{formatDate(c.created_at)}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{c.name} · {c.email}</p>
                  <p className="text-sm mt-2 whitespace-pre-wrap">{c.message}</p>
                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2"
                      onClick={async () => {
                        await supabase.from('contact_messages').delete().eq('id', c.id)
                        qc.invalidateQueries({ queryKey: ['contact_messages'] })
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  )}
                </div>
              ))}
              {!contacts.length && <p className="text-sm text-slate-500">No messages yet.</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="font-display font-semibold capitalize">{tab.replace(/_/g, ' ')}</h3>
              {Object.keys(draft).length === 0 && (
                <p className="text-sm text-slate-500">No fields yet — add a field or save defaults from migration.</p>
              )}
              {Object.entries(draft).map(([key, value]) =>
                String(value).length > 80 ? (
                  <Textarea
                    key={key}
                    label={key.replace(/_/g, ' ')}
                    value={value}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                    disabled={!canWrite}
                  />
                ) : (
                  <Input
                    key={key}
                    label={key.replace(/_/g, ' ')}
                    value={value}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                    disabled={!canWrite}
                  />
                ),
              )}
              {canWrite && (
                <div className="flex gap-2 pt-2">
                  <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                    <Save className="h-4 w-4" /> Save section
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const key = prompt('New field key')
                      if (key) setDraft({ ...draft, [key]: '' })
                    }}
                  >
                    Add field
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <Modal open={faqOpen} onClose={() => setFaqOpen(false)} title="Add FAQ" footer={
        <>
          <Button variant="outline" onClick={() => setFaqOpen(false)}>Cancel</Button>
          <Button loading={faqMutation.isPending} onClick={() => faqMutation.mutate()}>Save</Button>
        </>
      }>
        <div className="space-y-4">
          <Input label="Question" value={faqForm.question} onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })} />
          <Textarea label="Answer" value={faqForm.answer} onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })} />
        </div>
      </Modal>

      <Modal open={sponsorOpen} onClose={() => setSponsorOpen(false)} title="Add Sponsor" footer={
        <>
          <Button variant="outline" onClick={() => setSponsorOpen(false)}>Cancel</Button>
          <Button loading={sponsorMutation.isPending} onClick={() => sponsorMutation.mutate()}>Save</Button>
        </>
      }>
        <div className="space-y-4">
          <Input label="Name" value={sponsorForm.name} onChange={(e) => setSponsorForm({ ...sponsorForm, name: e.target.value })} />
          <Input label="Logo URL" value={sponsorForm.logo_url} onChange={(e) => setSponsorForm({ ...sponsorForm, logo_url: e.target.value })} />
          <Input label="Website" value={sponsorForm.website} onChange={(e) => setSponsorForm({ ...sponsorForm, website: e.target.value })} />
          <Select
            label="Tier"
            value={sponsorForm.tier}
            onChange={(e) => setSponsorForm({ ...sponsorForm, tier: e.target.value as SponsorTier })}
            options={[
              { value: 'platinum', label: 'Platinum' },
              { value: 'gold', label: 'Gold' },
              { value: 'silver', label: 'Silver' },
              { value: 'bronze', label: 'Bronze' },
            ]}
          />
        </div>
      </Modal>
    </div>
  )
}
