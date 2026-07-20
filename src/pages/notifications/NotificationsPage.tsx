import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Send } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { formatDateTime } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select, Textarea } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import type { Notification, NotificationType } from '@/types/database'

export function NotificationsPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    title: '',
    message: '',
    type: 'info' as NotificationType,
    link: '',
    target: 'all' as 'all' | 'organizers' | 'user',
    user_id: '',
  })

  const { data = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return data as Notification[]
    },
  })

  const { data: users = [] } = useQuery({
    queryKey: ['profiles-lite'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, email, role').order('full_name')
      return data ?? []
    },
  })

  const sendMutation = useMutation({
    mutationFn: async () => {
      let targets = users
      if (form.target === 'organizers') targets = users.filter((u) => u.role === 'organizer' || u.role === 'admin')
      if (form.target === 'user') targets = users.filter((u) => u.id === form.user_id)
      if (!targets.length) throw new Error('No recipients found')

      const rows = targets.map((u) => ({
        user_id: u.id,
        title: form.title,
        message: form.message,
        type: form.type,
        link: form.link || null,
        read: false,
      }))

      const { error } = await supabase.from('notifications').insert(rows)
      if (error) throw error
      await logActivity('notification_sent', 'notification', undefined, {
        type: form.type,
        title: form.title,
        count: rows.length,
      })
    },
    onSuccess: () => {
      toast.success('Notification(s) sent')
      qc.invalidateQueries({ queryKey: ['notifications'] })
      setOpen(false)
      setForm({ title: '', message: '', type: 'info', link: '', target: 'all', user_id: '' })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Writes to the shared notifications table (users see them on the website)."
        actions={
          canWrite ? (
            <Button onClick={() => setOpen(true)}>
              <Send className="h-4 w-4" /> Compose
            </Button>
          ) : undefined
        }
      />

      <div className="space-y-3">
        {isLoading && <Card className="p-6 text-sm text-slate-500">Loading…</Card>}
        {!isLoading && data.length === 0 && (
          <Card className="p-8 text-center text-sm text-slate-500">No notifications yet.</Card>
        )}
        {data.map((n) => (
          <Card key={n.id} className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold font-display">{n.title}</h3>
              <Badge status={n.type}>{n.type}</Badge>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{n.message}</p>
            <p className="mt-2 text-xs text-slate-500">
              User {n.user_id.slice(0, 8)}… · {formatDateTime(n.created_at)} · {n.read ? 'Read' : 'Unread'}
            </p>
          </Card>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Send Notification"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={sendMutation.isPending} onClick={() => sendMutation.mutate()}>
              <Send className="h-4 w-4" /> Send
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Type"
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value as NotificationType })}
            options={[
              { value: 'info', label: 'Info / Announcement' },
              { value: 'success', label: 'Success' },
              { value: 'warning', label: 'Warning / Reminder' },
              { value: 'event', label: 'Event' },
            ]}
          />
          <Select
            label="Audience"
            value={form.target}
            onChange={(e) => setForm({ ...form, target: e.target.value as typeof form.target })}
            options={[
              { value: 'all', label: 'All users' },
              { value: 'organizers', label: 'Organizers & admins' },
              { value: 'user', label: 'Single user' },
            ]}
          />
          {form.target === 'user' && (
            <Select
              label="User"
              value={form.user_id}
              onChange={(e) => setForm({ ...form, user_id: e.target.value })}
              options={[
                { value: '', label: 'Select user' },
                ...users.map((u) => ({ value: u.id, label: `${u.full_name || u.email}` })),
              ]}
            />
          )}
          <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Textarea label="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          <Input label="Link (optional)" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="/events" />
        </div>
      </Modal>
    </div>
  )
}
