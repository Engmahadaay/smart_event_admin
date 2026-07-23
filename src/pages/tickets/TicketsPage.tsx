import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Ban, Download, Eye } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { downloadBlob, formatCurrency, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { ConfirmDialog, Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { Ticket } from '@/types/database'

export function TicketsPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [statusFilter, setStatusFilter] = useState('all')
  const [detail, setDetail] = useState<Ticket | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)

  const { data = [], isLoading } = useQuery({
    queryKey: ['tickets'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tickets')
        .select('*, event:events(title, starts_at, venue), booking:bookings(booking_number)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Ticket[]
    },
  })

  useEffect(() => {
    const channel = supabase
      .channel('admin-tickets-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => {
        void qc.invalidateQueries({ queryKey: ['tickets'] })
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [qc])

  const filtered = useFilteredSorted(
    data.filter((t) => statusFilter === 'all' || t.status === statusFilter),
    table.search,
    (t, q) =>
      t.ticket_number.toLowerCase().includes(q) ||
      t.attendee_name.toLowerCase().includes(q) ||
      t.ticket_type_name.toLowerCase().includes(q) ||
      ((t.event as { title?: string } | null)?.title ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('invalidate_ticket', { p_ticket_id: id })
      if (error) {
        if (/Could not find the function|PGRST202|schema cache/i.test(error.message)) {
          const { error: updateError } = await supabase
            .from('tickets')
            .update({ status: 'cancelled' })
            .eq('id', id)
          if (updateError) throw updateError
        } else {
          throw error
        }
      }
      await logActivity('ticket_cancelled', 'ticket', id)
    },
    onSuccess: () => {
      toast.success('Ticket invalidated')
      qc.invalidateQueries({ queryKey: ['tickets'] })
      setCancelId(null)
      setDetail(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function downloadTicket(t: Ticket) {
    const event = t.event as { title?: string; starts_at?: string; venue?: string } | null
    const content = [
      'SMART EVENT TICKET',
      '==================',
      `Ticket: ${t.ticket_number}`,
      `Attendee: ${t.attendee_name}`,
      `Type: ${t.ticket_type_name}`,
      `Price: ${formatCurrency(Number(t.unit_price))}`,
      `Seat: ${t.seat_number || '—'}`,
      `Event: ${event?.title || '—'}`,
      `When: ${event?.starts_at || '—'}`,
      `Location: ${event?.venue || '—'}`,
      `QR: ${t.qr_token}`,
      `Status: ${t.status === 'used' ? 'Checked In' : t.status}`,
      t.checked_in_at ? `Checked in: ${t.checked_in_at}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    downloadBlob(content, `${t.ticket_number}.txt`, 'text/plain')
  }

  const columns: Column<Ticket>[] = useMemo(
    () => [
      {
        key: 'ticket',
        header: 'Ticket',
        render: (t) => (
          <div>
            <p className="font-medium font-mono text-xs">{t.ticket_number}</p>
            <p className="text-xs text-slate-500">{formatDateTime(t.created_at)}</p>
          </div>
        ),
      },
      { key: 'attendee', header: 'Attendee', render: (t) => t.attendee_name },
      {
        key: 'event',
        header: 'Event',
        render: (t) => (t.event as { title?: string } | null)?.title || '—',
      },
      { key: 'type', header: 'Type', mobileHidden: true, render: (t) => t.ticket_type_name },
      { key: 'price', header: 'Price', mobileHidden: true, render: (t) => formatCurrency(Number(t.unit_price)) },
      { key: 'status', header: 'Status', render: (t) => <Badge status={t.status} /> },
      {
        key: 'checked_in',
        header: 'Checked in',
        mobileHidden: true,
        render: (t) => (t.checked_in_at ? formatDateTime(t.checked_in_at) : '—'),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (t) => (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setDetail(t)}>
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => downloadTicket(t)}>
              <Download className="h-3.5 w-3.5" />
            </Button>
            {canWrite && t.status !== 'cancelled' && (
              <Button variant="ghost" size="sm" onClick={() => setCancelId(t.id)}>
                <Ban className="h-3.5 w-3.5 text-orange-500" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [canWrite],
  )

  const qrPayload = detail
    ? JSON.stringify({
        token: detail.qr_token,
        ticket: detail.ticket_number,
        event: detail.event_id,
      })
    : ''

  return (
    <div>
      <PageHeader
        title="Tickets"
        description="QR tickets issued on booking. Status syncs live with gate check-ins."
      />

      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchBar
          value={table.search}
          onChange={table.setSearch}
          placeholder="Search ticket #, attendee, event..."
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'valid', label: 'Valid' },
            { value: 'used', label: 'Checked In' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
          className="sm:w-48"
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(t) => t.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination
            page={table.page}
            pageSize={table.pageSize}
            total={total}
            onPageChange={table.setPage}
          />
        </div>
      </Card>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Ticket Details" size="lg">
        {detail && (
          <div className="grid gap-6 sm:grid-cols-[1fr_auto]">
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-slate-500">Ticket #</p>
                <p className="font-mono">{detail.ticket_number}</p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <Badge status={detail.status} />
              </div>
              <div>
                <p className="text-slate-500">Attendee</p>
                <p>{detail.attendee_name}</p>
              </div>
              <div>
                <p className="text-slate-500">Type</p>
                <p>{detail.ticket_type_name}</p>
              </div>
              <div>
                <p className="text-slate-500">Seat</p>
                <p>{detail.seat_number || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">Booking</p>
                <p>
                  {(detail.booking as { booking_number?: string } | null)?.booking_number || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Event</p>
                <p>{(detail.event as { title?: string } | null)?.title || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">Checked in</p>
                <p>{detail.checked_in_at ? formatDateTime(detail.checked_in_at) : '—'}</p>
              </div>
              {canWrite && detail.status !== 'cancelled' && (
                <div className="sm:col-span-2 pt-2">
                  <Button variant="danger" size="sm" onClick={() => setCancelId(detail.id)}>
                    <Ban className="h-3.5 w-3.5" /> Invalidate ticket
                  </Button>
                </div>
              )}
            </div>
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-100 dark:border-white/5 p-4">
              <QRCodeSVG value={qrPayload} size={160} level="M" includeMargin />
              <p className="text-xs text-slate-500 font-mono max-w-[10rem] break-all text-center">
                {detail.qr_token.slice(0, 16)}…
              </p>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!cancelId}
        title="Invalidate ticket?"
        message="Marks the ticket as cancelled. It can no longer be checked in at the gate."
        danger
        loading={cancelMutation.isPending}
        onCancel={() => setCancelId(null)}
        onConfirm={() => cancelId && cancelMutation.mutate(cancelId)}
      />
    </div>
  )
}
