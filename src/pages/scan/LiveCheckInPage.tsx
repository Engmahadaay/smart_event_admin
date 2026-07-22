import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDateTime } from '@/lib/utils'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { DataTable, type Column } from '@/components/ui/DataTable'
import type { Event } from '@/types/database'

interface CheckInRow {
  id: string
  event_id: string
  user_id: string
  ticket_id: string | null
  method: string
  checked_in_at: string
  events?: { title?: string } | null
  profiles?: { full_name?: string; email?: string } | null
  tickets?: { ticket_number?: string; attendee_name?: string; ticket_type_name?: string; status?: string } | null
}

export function LiveCheckInPage() {
  const { isAdmin, user } = useAuth()
  const qc = useQueryClient()
  const [eventId, setEventId] = useState('')

  const { data: events = [] } = useQuery({
    queryKey: ['checkin-events', user?.id, isAdmin],
    queryFn: async () => {
      if (isAdmin) {
        const { data, error } = await supabase
          .from('events')
          .select('id, title, starts_at, organizer_id')
          .neq('status', 'draft')
          .order('starts_at', { ascending: false })
        if (error) throw error
        return data as Event[]
      }
      const { data: ids, error: idErr } = await supabase.rpc('my_managed_event_ids')
      if (idErr) throw idErr
      const eventIds = (ids as string[]) || []
      if (!eventIds.length) return []
      const { data, error } = await supabase
        .from('events')
        .select('id, title, starts_at, organizer_id')
        .in('id', eventIds)
        .neq('status', 'draft')
        .order('starts_at', { ascending: false })
      if (error) throw error
      return data as Event[]
    },
  })

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['live-checkins', eventId],
    queryFn: async () => {
      let q = supabase
        .from('attendance')
        .select(
          '*, events(title), profiles!attendance_user_id_fkey(full_name, email), tickets(ticket_number, attendee_name, ticket_type_name, status)',
        )
        .order('checked_in_at', { ascending: false })
        .limit(100)
      if (eventId) q = q.eq('event_id', eventId)
      const { data, error } = await q
      if (error) throw error
      return (data || []) as CheckInRow[]
    },
  })

  useEffect(() => {
    const channel = supabase
      .channel('admin-live-checkins')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => {
        void qc.invalidateQueries({ queryKey: ['live-checkins'] })
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tickets' }, () => {
        void qc.invalidateQueries({ queryKey: ['live-checkins'] })
        void qc.invalidateQueries({ queryKey: ['tickets'] })
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [qc])

  const columns: Column<CheckInRow>[] = [
    {
      key: 'attendee',
      header: 'Attendee',
      render: (r) => (
        <div>
          <p className="font-medium">{r.tickets?.attendee_name || r.profiles?.full_name || '—'}</p>
          <p className="text-xs text-slate-500">{r.profiles?.email}</p>
        </div>
      ),
    },
    {
      key: 'event',
      header: 'Event',
      render: (r) => r.events?.title || '—',
    },
    {
      key: 'ticket',
      header: 'Ticket',
      render: (r) => (
        <div>
          <p className="font-mono text-xs">{r.tickets?.ticket_number || '—'}</p>
          <p className="text-xs text-slate-500">{r.tickets?.ticket_type_name || ''}</p>
        </div>
      ),
    },
    {
      key: 'time',
      header: 'Checked in',
      render: (r) => formatDateTime(r.checked_in_at),
    },
    {
      key: 'method',
      header: 'Method',
      render: (r) => <Badge status="valid">{r.method}</Badge>,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Live Check-ins"
        description="Realtime feed of gate scans. Updates sync with the public website."
      />

      <Card className="p-4 mb-4">
        <Select
          label="Filter by event"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          options={[
            { value: '', label: 'All events' },
            ...events.map((ev) => ({ value: ev.id, label: ev.title })),
          ]}
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(r) => r.id} loading={isLoading} emptyTitle="No check-ins yet" />
      </Card>
    </div>
  )
}
