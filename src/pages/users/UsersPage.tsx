import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Pencil, Ban, History, KeyRound, Building2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { adminCreateOrPromoteUser } from '@/lib/adminUsers'
import { logActivity } from '@/lib/activity'
import { formatDate, formatCurrency } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select, Textarea } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { AppRole, Booking, Event, Profile } from '@/types/database'

export function UsersPage() {
  const { canWrite, isAdmin, resetPassword } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [roleFilter, setRoleFilter] = useState('all')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Profile | null>(null)
  const [historyUser, setHistoryUser] = useState<Profile | null>(null)
  const [form, setForm] = useState({
    email: '',
    full_name: '',
    phone: '',
    organization: '',
    role: 'attendee' as AppRole,
    password: '',
  })

  const { data = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as Profile[]
    },
  })

  const { data: bookings = [] } = useQuery({
    queryKey: ['user-bookings', historyUser?.id],
    enabled: !!historyUser,
    queryFn: async () => {
      const { data } = await supabase
        .from('bookings')
        .select('*, event:events(title)')
        .eq('user_id', historyUser!.id)
        .order('booked_at', { ascending: false })
      return (data ?? []) as Booking[]
    },
  })

  const filtered = useFilteredSorted(
    data.filter((u) => roleFilter === 'all' || u.role === roleFilter),
    table.search,
    (u, q) =>
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const { error } = await supabase
          .from('profiles')
          .update({
            full_name: form.full_name,
            phone: form.phone || null,
            organization: form.organization || null,
            role: form.role,
          })
          .eq('id', editing.id)
        if (error) throw error
        await logActivity('user_updated', 'user', editing.id)
      } else {
        const profile = await adminCreateOrPromoteUser({
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name,
          phone: form.phone || undefined,
          organization: form.organization || undefined,
          role: form.role,
        })
        await logActivity('user_created', 'user', profile.id)
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'User updated' : 'User created')
      qc.invalidateQueries({ queryKey: ['users'] })
      setOpen(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const columns: Column<Profile>[] = useMemo(
    () => [
      {
        key: 'user',
        header: 'User',
        render: (u) => (
          <div>
            <p className="font-medium">{u.full_name || '—'}</p>
            <p className="text-xs text-slate-500">{u.email}</p>
          </div>
        ),
      },
      { key: 'org', header: 'Organization', render: (u) => u.organization || '—' },
      { key: 'role', header: 'Role', render: (u) => <Badge status={u.role === 'admin' ? 'active' : u.role}>{u.role}</Badge> },
      { key: 'created', header: 'Joined', render: (u) => formatDate(u.created_at) },
      {
        key: 'actions',
        header: 'Actions',
        render: (u) => (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setHistoryUser(u)} title="Booking history">
              <History className="h-3.5 w-3.5" />
            </Button>
            {canWrite && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(u)
                    setForm({
                      email: u.email,
                      full_name: u.full_name,
                      phone: u.phone ?? '',
                      organization: u.organization ?? '',
                      role: u.role,
                      password: '',
                    })
                    setOpen(true)
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    const { error } = await resetPassword(u.email)
                    if (error) toast.error(error)
                    else {
                      toast.success('Reset email sent')
                      await logActivity('user_password_reset', 'user', u.id)
                    }
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        ),
      },
    ],
    [canWrite, resetPassword],
  )

  return (
    <div>
      <PageHeader
        title="Users"
        description="Shared profiles table (attendees, organizers, admins)."
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setEditing(null)
                setForm({ email: '', full_name: '', phone: '', organization: '', role: 'attendee', password: '' })
                setOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Add User
            </Button>
          ) : undefined
        }
      />

      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search users..." />
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All roles' },
            { value: 'attendee', label: 'Attendee' },
            { value: 'organizer', label: 'Organizer' },
            { value: 'admin', label: 'Admin' },
          ]}
          className="sm:w-48"
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(u) => u.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit User' : 'Add User'}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          {!editing && (
            <>
              <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <Input label="Temporary Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </>
          )}
          <Input label="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Organization" value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} />
          <Select
            label="Role"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as AppRole })}
            options={[
              { value: 'attendee', label: 'Attendee' },
              { value: 'organizer', label: 'Organizer' },
              ...(isAdmin ? [{ value: 'admin', label: 'Admin' }] : []),
            ]}
          />
        </div>
      </Modal>

      <Modal open={!!historyUser} onClose={() => setHistoryUser(null)} title={`Bookings · ${historyUser?.full_name || historyUser?.email}`} size="lg">
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings for this user.</p>
        ) : (
          <ul className="space-y-2">
            {bookings.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-white/5 px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{b.booking_number}</p>
                  <p className="text-xs text-slate-500">
                    {(b.event as { title?: string } | null)?.title || 'Event'} · {formatDate(b.booked_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p>{formatCurrency(Number(b.total_amount))}</p>
                  <Badge status={b.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  )
}

/** Organizers = profiles with role organizer (no separate organizers table). */
export function OrganizersPage() {
  const { canWrite, isAdmin } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Profile | null>(null)
  const [editing, setEditing] = useState<Profile | null>(null)
  const [form, setForm] = useState({
    email: '',
    full_name: '',
    phone: '',
    organization: '',
    bio: '',
    password: '',
  })

  const { data = [], isLoading } = useQuery({
    queryKey: ['organizers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'organizer')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Profile[]
    },
  })

  const { data: orgEvents = [] } = useQuery({
    queryKey: ['organizer-events', detail?.id],
    enabled: !!detail,
    queryFn: async () => {
      const { data } = await supabase.from('events').select('*').eq('organizer_id', detail!.id)
      return (data ?? []) as Event[]
    },
  })

  const { data: revenueByOrg = {} } = useQuery({
    queryKey: ['organizer-revenue'],
    queryFn: async () => {
      const { data: events } = await supabase.from('events').select('id, organizer_id')
      const { data: bookings } = await supabase
        .from('bookings')
        .select('event_id, total_amount, status')
        .eq('status', 'confirmed')
      const map: Record<string, number> = {}
      for (const e of events ?? []) {
        if (!e.organizer_id) continue
        const sum = (bookings ?? [])
          .filter((b) => b.event_id === e.id)
          .reduce((s, b) => s + Number(b.total_amount), 0)
        map[e.organizer_id] = (map[e.organizer_id] || 0) + sum
      }
      return map
    },
  })

  const filtered = useFilteredSorted(
    data,
    table.search,
    (o, q) =>
      o.full_name.toLowerCase().includes(q) ||
      o.email.toLowerCase().includes(q) ||
      (o.organization ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const { error } = await supabase
          .from('profiles')
          .update({
            full_name: form.full_name,
            phone: form.phone || null,
            organization: form.organization || null,
            bio: form.bio || null,
            role: 'organizer',
          })
          .eq('id', editing.id)
        if (error) throw error
        await logActivity('organizer_updated', 'user', editing.id)
      } else {
        if (!form.email.trim()) throw new Error('Email is required')
        if (!form.password || form.password.length < 8) {
          throw new Error('Password must be at least 8 characters')
        }
        const profile = await adminCreateOrPromoteUser({
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name,
          phone: form.phone || undefined,
          organization: form.organization || undefined,
          bio: form.bio || undefined,
          role: 'organizer',
        })
        await logActivity('organizer_created', 'user', profile.id)
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Organizer updated' : 'Organizer added')
      qc.invalidateQueries({ queryKey: ['organizers'] })
      qc.invalidateQueries({ queryKey: ['users'] })
      setOpen(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const demoteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('profiles').update({ role: 'attendee' }).eq('id', id)
      if (error) throw error
      await logActivity('organizer_demoted', 'user', id)
    },
    onSuccess: () => {
      toast.success('Organizer suspended (role set to attendee)')
      qc.invalidateQueries({ queryKey: ['organizers'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const columns: Column<Profile>[] = useMemo(
    () => [
      {
        key: 'company',
        header: 'Organizer',
        render: (o: Profile) => (
          <div>
            <p className="font-medium">{o.organization || o.full_name}</p>
            <p className="text-xs text-slate-500">{o.full_name} · {o.email}</p>
          </div>
        ),
      },
      { key: 'phone', header: 'Phone', render: (o: Profile) => o.phone || '—' },
      {
        key: 'revenue',
        header: 'Revenue',
        render: (o: Profile) => formatCurrency(revenueByOrg[o.id] || 0),
      },
      { key: 'role', header: 'Role', render: () => <Badge status="approved">organizer</Badge> },
      {
        key: 'actions',
        header: 'Actions',
        render: (o: Profile) => (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setDetail(o)}>
              <Building2 className="h-3.5 w-3.5" />
            </Button>
            {canWrite && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(o)
                    setForm({
                      email: o.email,
                      full_name: o.full_name,
                      phone: o.phone ?? '',
                      organization: o.organization ?? '',
                      bio: o.bio ?? '',
                      password: '',
                    })
                    setOpen(true)
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                {isAdmin && (
                  <Button variant="ghost" size="sm" onClick={() => demoteMutation.mutate(o.id)} title="Suspend">
                    <Ban className="h-3.5 w-3.5 text-orange-500" />
                  </Button>
                )}
              </>
            )}
          </div>
        ),
      },
    ],
    [canWrite, isAdmin, revenueByOrg, demoteMutation],
  )

  return (
    <div>
      <PageHeader
        title="Organizers"
        description="Create organizers from admin. Public website is for attendee registration only."
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setEditing(null)
                setForm({ email: '', full_name: '', phone: '', organization: '', bio: '', password: '' })
                setOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Add Organizer
            </Button>
          ) : undefined
        }
      />

      <Card className="p-4 mb-4">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search organizers..." />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(o) => o.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Organizer' : 'Add Organizer'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>Save</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {!editing && (
            <>
              <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <Input
                label="Login password"
                type="password"
                required
                placeholder="Min 8 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </>
          )}
          <Input label="Contact name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <Input label="Organization" value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Textarea label="Bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="sm:col-span-2" />
        </div>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Organizer Profile" size="lg">
        {detail && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div><p className="text-slate-500">Organization</p><p className="font-medium">{detail.organization || '—'}</p></div>
              <div><p className="text-slate-500">Contact</p><p className="font-medium">{detail.full_name}</p></div>
              <div><p className="text-slate-500">Email</p><p>{detail.email}</p></div>
              <div><p className="text-slate-500">Phone</p><p>{detail.phone || '—'}</p></div>
              <div><p className="text-slate-500">Revenue</p><p className="font-medium">{formatCurrency(revenueByOrg[detail.id] || 0)}</p></div>
            </div>
            <div>
              <h4 className="font-medium mb-2">Organizer Events</h4>
              {orgEvents.length === 0 ? (
                <p className="text-sm text-slate-500">No events yet</p>
              ) : (
                <ul className="space-y-2">
                  {orgEvents.map((e) => (
                    <li key={e.id} className="flex justify-between text-sm rounded-xl border border-slate-100 dark:border-white/5 px-3 py-2">
                      <span>{e.title}</span>
                      <Badge status={e.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
