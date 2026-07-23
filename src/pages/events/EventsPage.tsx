import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Copy, Plus, Pencil, Trash2, Eye, EyeOff, Ban } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { formatCurrency, formatDate, slugify } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select, Textarea } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { ConfirmDialog, Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { Event, EventStatus, TicketType } from '@/types/database'

const emptyForm = {
  title: '',
  description: '',
  banner_url: '',
  category_id: '',
  organizer_ids: [] as string[],
  organizer_name: '',
  venue: '',
  address: '',
  city: '',
  location_lat: '',
  location_lng: '',
  starts_at: '',
  ends_at: '',
  capacity: 100,
  status: 'draft' as EventStatus,
  is_featured: false,
  is_popular: false,
}

function toLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function EventsPage() {
  const { canWrite, user, isAdmin } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [statusFilter, setStatusFilter] = useState('all')
  const [open, setOpen] = useState(false)
  const [ticketOpen, setTicketOpen] = useState(false)
  const [editing, setEditing] = useState<Event | null>(null)
  const [ticketEvent, setTicketEvent] = useState<Event | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [ticketForm, setTicketForm] = useState({ name: 'General Admission', description: '', price: 49, quantity_total: 100 })
  const [confirm, setConfirm] = useState<{ id: string; action: string } | null>(null)

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['events', user?.id, isAdmin],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select(
          '*, category:categories(*), organizer:profiles!events_organizer_id_fkey(*), event_organizers(organizer_id, organizer:profiles!event_organizers_organizer_id_fkey(id, full_name, email, organization))',
        )
        .order('created_at', { ascending: false })
      if (error) {
        const fallback = await supabase
          .from('events')
          .select('*, category:categories(*), event_organizers(organizer_id)')
          .order('created_at', { ascending: false })
        if (fallback.error) throw fallback.error
        return fallback.data as Event[]
      }
      return data as Event[]
    },
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const { data } = await supabase.from('categories').select('*').order('name')
      return data ?? []
    },
  })

  const { data: organizers = [] } = useQuery({
    queryKey: ['organizer-profiles'],
    enabled: isAdmin,
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, email, organization, role')
        .in('role', ['organizer', 'admin'])
        .order('full_name')
      return data ?? []
    },
  })

  const { data: ticketTypes = [], refetch: refetchTicketTypes } = useQuery({
    queryKey: ['ticket-types', ticketEvent?.id],
    enabled: !!ticketEvent,
    queryFn: async () => {
      const { data } = await supabase
        .from('ticket_types')
        .select('*')
        .eq('event_id', ticketEvent!.id)
        .order('sort_order')
      return (data ?? []) as TicketType[]
    },
  })

  const filtered = useFilteredSorted(
    events.filter((e) => statusFilter === 'all' || e.status === statusFilter),
    table.search,
    (e, q) =>
      e.title.toLowerCase().includes(q) ||
      e.venue.toLowerCase().includes(q) ||
      e.status.includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const saveMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = isAdmin
        ? form.organizer_ids
        : form.organizer_ids.length
          ? form.organizer_ids
          : user?.id
            ? [user.id]
            : []
      const primaryId = selectedIds[0] || user?.id || null
      const primary = organizers.find((o) => o.id === primaryId)
      const names = selectedIds
        .map((id) => organizers.find((o) => o.id === id)?.full_name || organizers.find((o) => o.id === id)?.organization)
        .filter(Boolean)
      const payload = {
        title: form.title.trim(),
        description: form.description,
        banner_url: form.banner_url || null,
        category_id: form.category_id || null,
        organizer_id: primaryId,
        organizer_name: form.organizer_name || names.join(', ') || primary?.full_name || null,
        venue: form.venue,
        address: form.address || null,
        city: form.city || null,
        location_lat: form.location_lat ? Number(form.location_lat) : null,
        location_lng: form.location_lng ? Number(form.location_lng) : null,
        starts_at: new Date(form.starts_at).toISOString(),
        ends_at: new Date(form.ends_at).toISOString(),
        capacity: form.capacity,
        status: form.status,
        is_featured: form.is_featured,
        is_popular: form.is_popular,
      }

      let eventId = editing?.id

      if (editing) {
        const { error } = await supabase.from('events').update(payload).eq('id', editing.id)
        if (error) throw error
        await logActivity('event_updated', 'event', editing.id, { title: form.title })
      } else {
        const slug = `${slugify(form.title)}-${Date.now().toString(36)}`
        const { data, error } = await supabase
          .from('events')
          .insert({ ...payload, slug, seats_taken: 0 })
          .select('id')
          .single()
        if (error) throw error
        eventId = data.id
        await logActivity('event_created', 'event', eventId, { title: form.title })
      }

      if (eventId && isAdmin) {
        await supabase.from('event_organizers').delete().eq('event_id', eventId)
        if (selectedIds.length) {
          const { error: linkError } = await supabase.from('event_organizers').insert(
            selectedIds.map((organizer_id) => ({ event_id: eventId!, organizer_id })),
          )
          if (linkError) throw linkError
        }
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Event updated' : 'Event created')
      qc.invalidateQueries({ queryKey: ['events'] })
      setOpen(false)
      setEditing(null)
      setForm(emptyForm)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const actionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: string }) => {
      const event = events.find((e) => e.id === id)
      if (!event) throw new Error('Event not found')

      if (action === 'delete') {
        const { error } = await supabase.from('events').delete().eq('id', id)
        if (error) throw error
        await logActivity('event_deleted', 'event', id)
        return
      }

      if (action === 'duplicate') {
        const { id: _id, created_at: _c, updated_at: _u, category: _cat, organizer: _org, ...rest } = event
        const { error } = await supabase.from('events').insert({
          ...rest,
          title: `${event.title} (Copy)`,
          slug: `${slugify(event.title)}-copy-${Date.now().toString(36)}`,
          status: 'draft',
          seats_taken: 0,
        })
        if (error) throw error
        await logActivity('event_duplicated', 'event', id)
        return
      }

      const statusMap: Record<string, EventStatus> = {
        publish: 'upcoming',
        unpublish: 'draft',
        cancel: 'cancelled',
      }
      const status = statusMap[action]
      if (!status) throw new Error('Unknown action')
      const { error } = await supabase.from('events').update({ status }).eq('id', id)
      if (error) throw error
      await logActivity(`event_${action}`, 'event', id, { status })
    },
    onSuccess: () => {
      toast.success('Action completed')
      qc.invalidateQueries({ queryKey: ['events'] })
      setConfirm(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const addTicketType = useMutation({
    mutationFn: async () => {
      if (!ticketEvent) throw new Error('No event')
      const { error } = await supabase.from('ticket_types').insert({
        event_id: ticketEvent.id,
        name: ticketForm.name,
        description: ticketForm.description,
        price: ticketForm.price,
        quantity_total: ticketForm.quantity_total,
        quantity_sold: 0,
        is_active: true,
        sort_order: ticketTypes.length,
      })
      if (error) throw error
      await logActivity('ticket_type_created', 'event', ticketEvent.id)
    },
    onSuccess: () => {
      toast.success('Ticket type added')
      void refetchTicketTypes()
      setTicketForm({ name: 'General Admission', description: '', price: 49, quantity_total: 100 })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function openEdit(event: Event) {
    const assigned =
      event.event_organizers?.map((eo) => eo.organizer_id).filter(Boolean) ??
      (event.organizer_id ? [event.organizer_id] : [])
    setEditing(event)
    setForm({
      title: event.title,
      description: event.description ?? '',
      banner_url: event.banner_url ?? '',
      category_id: event.category_id ?? '',
      organizer_ids: assigned,
      organizer_name: event.organizer_name ?? '',
      venue: event.venue,
      address: event.address ?? '',
      city: event.city ?? '',
      location_lat: event.location_lat != null ? String(event.location_lat) : '',
      location_lng: event.location_lng != null ? String(event.location_lng) : '',
      starts_at: toLocalInput(event.starts_at),
      ends_at: toLocalInput(event.ends_at),
      capacity: event.capacity,
      status: event.status,
      is_featured: event.is_featured,
      is_popular: event.is_popular,
    })
    setOpen(true)
  }

  const columns: Column<Event>[] = useMemo(
    () => [
      {
        key: 'title',
        header: 'Event',
        render: (e) => (
          <div className="min-w-0 sm:min-w-[180px]">
            <p className="font-medium truncate max-w-[220px] sm:max-w-none">{e.title}</p>
            <p className="text-xs text-slate-500 truncate">{formatDate(e.starts_at)} · {e.venue}</p>
          </div>
        ),
      },
      {
        mobileHidden: true,
        key: 'category',
        header: 'Category',
        render: (e) => e.category?.name ?? '—',
      },
      {
        mobileHidden: true,
        key: 'organizer',
        header: 'Organizers',
        render: (e) => {
          const names =
            e.event_organizers
              ?.map((eo) => eo.organizer?.full_name || eo.organizer?.organization)
              .filter(Boolean) ?? []
          if (names.length) return names.join(', ')
          return e.organizer_name || e.organizer?.full_name || '—'
        },
      },
      {
        key: 'seats',
        header: 'Seats',
        render: (e) => `${e.seats_taken}/${e.capacity}`,
      },
      { key: 'status', header: 'Status', render: (e) => <Badge status={e.status} /> },
      {
        key: 'actions',
        header: 'Actions',
        render: (e) => (
          <div className="flex flex-wrap gap-1">
            {canWrite && (
              <>
                <Button variant="ghost" size="sm" onClick={() => openEdit(e)} title="Edit">
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTicketEvent(e)
                    setTicketOpen(true)
                  }}
                  title="Ticket types"
                >
                  <span className="text-xs font-medium">Tickets</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    actionMutation.mutate({
                      id: e.id,
                      action: e.status === 'draft' ? 'publish' : 'unpublish',
                    })
                  }
                  title={e.status === 'draft' ? 'Publish' : 'Unpublish'}
                >
                  {e.status === 'draft' ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => actionMutation.mutate({ id: e.id, action: 'duplicate' })}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirm({ id: e.id, action: 'cancel' })}>
                  <Ban className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirm({ id: e.id, action: 'delete' })}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              </>
            )}
          </div>
        ),
      },
    ],
    [canWrite, actionMutation],
  )

  return (
    <div>
      <PageHeader
        title="Events"
        description={
          isAdmin
            ? 'Create events and assign one or more organizers.'
            : 'Events assigned to you. Manage ticket types and details for these events only.'
        }
        actions={
          canWrite && isAdmin ? (
            <Button
              onClick={() => {
                setEditing(null)
                setForm(emptyForm)
                setOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Add Event
            </Button>
          ) : undefined
        }
      />

      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search events..." />
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            table.setPage(1)
          }}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'draft', label: 'Draft' },
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'ongoing', label: 'Ongoing' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
          className="w-full sm:w-48"
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(e) => e.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Event' : 'Add Event'}
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {editing ? 'Save changes' : 'Create event'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Event Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="sm:col-span-2" />
          <Textarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-2" />
          <Input label="Banner Image URL" value={form.banner_url} onChange={(e) => setForm({ ...form, banner_url: e.target.value })} className="sm:col-span-2" />
          <Select
            label="Category"
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            options={[{ value: '', label: 'Select category' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
          {isAdmin ? (
            <div className="space-y-1.5">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Organizers (multi-select)
              </span>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 p-2 space-y-1">
                {organizers.map((o) => {
                  const checked = form.organizer_ids.includes(o.id)
                  return (
                    <label
                      key={o.id}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setForm((prev) => ({
                            ...prev,
                            organizer_ids: checked
                              ? prev.organizer_ids.filter((id) => id !== o.id)
                              : [...prev.organizer_ids, o.id],
                          }))
                        }}
                      />
                      <span className="truncate">{o.full_name || o.email}</span>
                    </label>
                  )
                })}
                {!organizers.length && (
                  <p className="px-2 py-1 text-xs text-slate-500">No organizer profiles found.</p>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Each selected organizer can manage and scan this event only.
              </p>
            </div>
          ) : (
            <Input label="Organizer" value="You (assigned organizer)" disabled />
          )}
          <Input label="Organizer display name" value={form.organizer_name} onChange={(e) => setForm({ ...form, organizer_name: e.target.value })} />
          <Input label="Starts at" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
          <Input label="Ends at" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
          <Input label="Location" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
          <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          <Input label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="sm:col-span-2" />
          <Input label="Latitude" value={form.location_lat} onChange={(e) => setForm({ ...form, location_lat: e.target.value })} />
          <Input label="Longitude" value={form.location_lng} onChange={(e) => setForm({ ...form, location_lng: e.target.value })} />
          <Input label="Capacity" type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} />
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as EventStatus })}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'ongoing', label: 'Ongoing' },
              { value: 'completed', label: 'Completed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
          <label className="flex items-center gap-2 text-sm pt-7">
            <input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm pt-7">
            <input type="checkbox" checked={form.is_popular} onChange={(e) => setForm({ ...form, is_popular: e.target.checked })} />
            Popular
          </label>
        </div>
      </Modal>

      <Modal
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title={`Ticket types · ${ticketEvent?.title ?? ''}`}
        size="lg"
      >
        <div className="space-y-4">
          <ul className="space-y-2">
            {ticketTypes.map((t) => (
              <li key={t.id} className="flex justify-between rounded-xl border border-slate-100 dark:border-white/5 px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-xs text-slate-500">
                    {formatCurrency(Number(t.price))} · sold {t.quantity_sold}/{t.quantity_total}
                  </p>
                </div>
                <Badge status={t.is_active ? 'active' : 'suspended'}>{t.is_active ? 'Active' : 'Off'}</Badge>
              </li>
            ))}
            {!ticketTypes.length && <p className="text-sm text-slate-500">No ticket types yet.</p>}
          </ul>
          {canWrite && (
            <div className="grid gap-3 sm:grid-cols-2 border-t border-slate-100 dark:border-white/5 pt-4">
              <Input label="Name" value={ticketForm.name} onChange={(e) => setTicketForm({ ...ticketForm, name: e.target.value })} />
              <Input label="Price" type="number" min={0} step="0.01" value={ticketForm.price} onChange={(e) => setTicketForm({ ...ticketForm, price: Number(e.target.value) })} />
              <Input label="Quantity" type="number" min={1} value={ticketForm.quantity_total} onChange={(e) => setTicketForm({ ...ticketForm, quantity_total: Number(e.target.value) })} />
              <Input label="Description" value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} />
              <Button className="sm:col-span-2" loading={addTicketType.isPending} onClick={() => addTicketType.mutate()}>
                Add ticket type
              </Button>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.action === 'delete' ? 'Delete event?' : 'Cancel event?'}
        message={
          confirm?.action === 'delete'
            ? 'This deletes the event from the shared database (website will update too).'
            : 'Marks the event as cancelled in the shared events table.'
        }
        danger
        loading={actionMutation.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && actionMutation.mutate(confirm)}
      />
    </div>
  )
}
