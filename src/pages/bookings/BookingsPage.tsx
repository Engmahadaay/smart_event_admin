import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Download, Eye, Ban, RotateCcw, Ticket } from 'lucide-react'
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
import type { Booking, Ticket as TicketRow } from '@/types/database'

export function BookingsPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [detail, setDetail] = useState<Booking | null>(null)
  const [confirm, setConfirm] = useState<{ id: string; action: 'cancel' | 'refund' } | null>(null)

  const { data = [], isLoading } = useQuery({
    queryKey: ['bookings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bookings')
        .select('*, event:events(title, starts_at, venue), user:profiles(full_name, email)')
        .order('booked_at', { ascending: false })
      if (error) throw error
      return data as Booking[]
    },
  })

  const { data: detailTickets = [] } = useQuery({
    queryKey: ['booking-tickets', detail?.id],
    enabled: !!detail,
    queryFn: async () => {
      const { data } = await supabase.from('tickets').select('*').eq('booking_id', detail!.id)
      return (data ?? []) as TicketRow[]
    },
  })

  const filtered = useFilteredSorted(
    data.filter(
      (b) =>
        (statusFilter === 'all' || b.status === statusFilter) &&
        (paymentFilter === 'all' || b.payment_status === paymentFilter),
    ),
    table.search,
    (b, q) =>
      b.booking_number.toLowerCase().includes(q) ||
      b.buyer_name.toLowerCase().includes(q) ||
      b.buyer_email.toLowerCase().includes(q) ||
      ((b.event as { title?: string } | null)?.title ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const actionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'cancel' | 'refund' }) => {
      if (action === 'cancel') {
        const { error } = await supabase
          .from('bookings')
          .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
          .eq('id', id)
        if (error) throw error
        await supabase.from('tickets').update({ status: 'cancelled' }).eq('booking_id', id)
      } else {
        const { error } = await supabase
          .from('bookings')
          .update({ payment_status: 'refunded', status: 'cancelled', cancelled_at: new Date().toISOString() })
          .eq('id', id)
        if (error) throw error
        await supabase.from('tickets').update({ status: 'cancelled' }).eq('booking_id', id)
      }
      await logActivity(`booking_${action}`, 'booking', id)
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === 'cancel' ? 'Booking cancelled' : 'Booking refunded')
      qc.invalidateQueries({ queryKey: ['bookings'] })
      qc.invalidateQueries({ queryKey: ['tickets'] })
      setConfirm(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function downloadTicket(b: Booking) {
    const event = b.event as { title?: string; starts_at?: string; venue?: string } | null
    const content = [
      'SMART EVENT TICKET / BOOKING',
      '===========================',
      `Booking: ${b.booking_number}`,
      `Buyer: ${b.buyer_name} <${b.buyer_email}>`,
      `Event: ${event?.title || '—'}`,
      `When: ${event?.starts_at || '—'}`,
      `Location: ${event?.venue || '—'}`,
      `Total: ${formatCurrency(Number(b.total_amount))} ${b.currency}`,
      `Payment: ${b.payment_status} via ${b.payment_method}`,
      `Status: ${b.status}`,
    ].join('\n')
    downloadBlob(content, `${b.booking_number}.txt`, 'text/plain')
    void logActivity('ticket_downloaded', 'booking', b.id)
  }

  const columns: Column<Booking>[] = useMemo(
    () => [
      {
        key: 'code',
        header: 'Booking',
        render: (b) => (
          <div>
            <p className="font-medium">{b.booking_number}</p>
            <p className="text-xs text-slate-500">{formatDateTime(b.booked_at)}</p>
          </div>
        ),
      },
      {
        key: 'buyer',
        header: 'Buyer',
        render: (b) => (
          <div>
            <p>{b.buyer_name}</p>
            <p className="text-xs text-slate-500">{b.buyer_email}</p>
          </div>
        ),
      },
      {
        key: 'event',
        header: 'Event',
        render: (b) => (b.event as { title?: string } | null)?.title || '—',
      },
      { key: 'total', header: 'Total', render: (b) => formatCurrency(Number(b.total_amount)) },
      { key: 'status', header: 'Status', render: (b) => <Badge status={b.status} /> },
      { key: 'payment', header: 'Payment', render: (b) => <Badge status={b.payment_status} /> },
      {
        key: 'actions',
        header: 'Actions',
        render: (b) => (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setDetail(b)}><Eye className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="sm" onClick={() => downloadTicket(b)}><Download className="h-3.5 w-3.5" /></Button>
            {canWrite && (
              <>
                <Button variant="ghost" size="sm" onClick={() => setConfirm({ id: b.id, action: 'cancel' })}>
                  <Ban className="h-3.5 w-3.5 text-orange-500" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirm({ id: b.id, action: 'refund' })}>
                  <RotateCcw className="h-3.5 w-3.5 text-violet-500" />
                </Button>
              </>
            )}
          </div>
        ),
      },
    ],
    [canWrite],
  )

  return (
    <div>
      <PageHeader title="Bookings" description="Shared bookings table — same data as the public website." />

      <Card className="p-4 mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search booking #, buyer, event..." />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All booking statuses' },
            { value: 'pending', label: 'Pending' },
            { value: 'confirmed', label: 'Confirmed' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
          className="lg:w-48"
        />
        <Select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All payment statuses' },
            { value: 'pay_at_venue', label: 'Pay at location' },
            { value: 'paid', label: 'Paid' },
            { value: 'refunded', label: 'Refunded' },
            { value: 'waived', label: 'Waived' },
          ]}
          className="lg:w-48"
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(b) => b.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Booking Details" size="lg">
        {detail && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <Field label="Booking #" value={detail.booking_number} />
              <Field label="Booked at" value={formatDateTime(detail.booked_at)} />
              <Field label="Buyer" value={`${detail.buyer_name} · ${detail.buyer_email}`} />
              <Field label="Event" value={(detail.event as { title?: string } | null)?.title || '—'} />
              <Field label="Subtotal" value={formatCurrency(Number(detail.subtotal))} />
              <Field label="Total" value={formatCurrency(Number(detail.total_amount))} />
              <Field label="Status" value={detail.status} />
              <Field label="Payment" value={`${detail.payment_status} / ${detail.payment_method}`} />
            </div>
            <div>
              <h4 className="font-medium mb-2 flex items-center gap-2"><Ticket className="h-4 w-4" /> Tickets</h4>
              <ul className="space-y-2">
                {detailTickets.map((t) => (
                  <li key={t.id} className="flex justify-between text-sm rounded-xl border border-slate-100 dark:border-white/5 px-3 py-2">
                    <span>{t.ticket_number} · {t.ticket_type_name} · {t.attendee_name}</span>
                    <Badge status={t.status} />
                  </li>
                ))}
                {!detailTickets.length && <p className="text-sm text-slate-500">No tickets</p>}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.action === 'cancel' ? 'Cancel booking?' : 'Refund booking?'}
        message="Updates the shared bookings and tickets tables (website syncs automatically)."
        danger
        loading={actionMutation.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && actionMutation.mutate(confirm)}
      />
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-slate-500">{label}</p>
      <p className="font-medium capitalize">{value}</p>
    </div>
  )
}
