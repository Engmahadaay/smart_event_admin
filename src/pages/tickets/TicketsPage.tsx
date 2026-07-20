import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Ban, Download, Eye } from 'lucide-react'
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
      const { error } = await supabase.from('tickets').update({ status: 'cancelled' }).eq('id', id)
      if (error) throw error
      await logActivity('ticket_cancelled', 'ticket', id)
    },
    onSuccess: () => {
      toast.success('Ticket cancelled')
      qc.invalidateQueries({ queryKey: ['tickets'] })
      setCancelId(null)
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
      `Status: ${t.status}`,
    ].join('\n')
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
      { key: 'type', header: 'Type', render: (t) => t.ticket_type_name },
      { key: 'price', header: 'Price', render: (t) => formatCurrency(Number(t.unit_price)) },
      { key: 'status', header: 'Status', render: (t) => <Badge status={t.status} /> },
      {
        key: 'actions',
        header: 'Actions',
        render: (t) => (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setDetail(t)}><Eye className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="sm" onClick={() => downloadTicket(t)}><Download className="h-3.5 w-3.5" /></Button>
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

  return (
    <div>
      <PageHeader title="Tickets" description="Shared tickets table — QR tickets issued by the website." />

      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search ticket #, attendee, event..." />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'valid', label: 'Valid' },
            { value: 'used', label: 'Used' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
          className="sm:w-48"
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(t) => t.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Ticket Details">
        {detail && (
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div><p className="text-slate-500">Ticket #</p><p className="font-mono">{detail.ticket_number}</p></div>
            <div><p className="text-slate-500">QR Token</p><p className="font-mono text-xs break-all">{detail.qr_token}</p></div>
            <div><p className="text-slate-500">Attendee</p><p>{detail.attendee_name}</p></div>
            <div><p className="text-slate-500">Type</p><p>{detail.ticket_type_name}</p></div>
            <div><p className="text-slate-500">Seat</p><p>{detail.seat_number || '—'}</p></div>
            <div><p className="text-slate-500">Status</p><Badge status={detail.status} /></div>
            <div><p className="text-slate-500">Booking</p><p>{(detail.booking as { booking_number?: string } | null)?.booking_number || '—'}</p></div>
            <div><p className="text-slate-500">Event</p><p>{(detail.event as { title?: string } | null)?.title || '—'}</p></div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!cancelId}
        title="Cancel ticket?"
        message="Marks the ticket as cancelled in the shared tickets table."
        danger
        loading={cancelMutation.isPending}
        onCancel={() => setCancelId(null)}
        onConfirm={() => cancelId && cancelMutation.mutate(cancelId)}
      />
    </div>
  )
}
