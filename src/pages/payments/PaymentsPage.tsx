import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { CheckCircle2, RotateCcw, DollarSign, MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader, StatCard } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { Booking, PaymentStatus } from '@/types/database'

/** Payments are stored on the shared `bookings` table (payment_status / payment_method). */
export function PaymentsPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [statusFilter, setStatusFilter] = useState('all')

  const { data = [], isLoading } = useQuery({
    queryKey: ['payments-from-bookings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bookings')
        .select('*, event:events(title)')
        .order('booked_at', { ascending: false })
      if (error) throw error
      return data as Booking[]
    },
  })

  const stats = useMemo(() => ({
    paid: data.filter((p) => p.payment_status === 'paid').length,
    venue: data.filter((p) => p.payment_status === 'pay_at_venue').length,
    refunded: data.filter((p) => p.payment_status === 'refunded').length,
    revenue: data
      .filter((p) => p.payment_status === 'paid' || (p.status === 'confirmed' && p.payment_status !== 'refunded'))
      .reduce((s, p) => s + Number(p.total_amount), 0),
  }), [data])

  const filtered = useFilteredSorted(
    data.filter((p) => statusFilter === 'all' || p.payment_status === statusFilter),
    table.search,
    (p, q) =>
      p.booking_number.toLowerCase().includes(q) ||
      p.buyer_email.toLowerCase().includes(q) ||
      p.payment_method.toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const updateMutation = useMutation({
    mutationFn: async ({ id, payment_status }: { id: string; payment_status: PaymentStatus }) => {
      const { error } = await supabase.from('bookings').update({ payment_status }).eq('id', id)
      if (error) throw error
      await logActivity(`payment_${payment_status}`, 'booking', id)
    },
    onSuccess: () => {
      toast.success('Payment status updated')
      qc.invalidateQueries({ queryKey: ['payments-from-bookings'] })
      qc.invalidateQueries({ queryKey: ['bookings'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const columns: Column<Booking>[] = [
    {
      key: 'tx',
      header: 'Booking',
      render: (p) => (
        <div>
          <p className="font-medium font-mono text-xs">{p.booking_number}</p>
          <p className="text-xs text-slate-500">{formatDateTime(p.booked_at)}</p>
        </div>
      ),
    },
    {
      key: 'event',
      header: 'Event',
      render: (p) => (p.event as { title?: string } | null)?.title || '—',
    },
    { key: 'method', header: 'Method', render: (p) => p.payment_method },
    { key: 'amount', header: 'Amount', render: (p) => formatCurrency(Number(p.total_amount)) },
    { key: 'status', header: 'Payment status', render: (p) => <Badge status={p.payment_status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (p) =>
        canWrite ? (
          <div className="flex gap-1">
            {p.payment_status === 'pay_at_venue' && (
              <Button size="sm" variant="outline" onClick={() => updateMutation.mutate({ id: p.id, payment_status: 'paid' })}>
                Mark paid
              </Button>
            )}
            {p.payment_status !== 'refunded' && (
              <Button size="sm" variant="ghost" onClick={() => updateMutation.mutate({ id: p.id, payment_status: 'refunded' })}>
                Refund
              </Button>
            )}
          </div>
        ) : null,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Payments"
        description="Payment data lives on bookings (no separate payments table)."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
        <StatCard label="Tracked revenue" value={formatCurrency(stats.revenue)} icon={<DollarSign className="h-5 w-5" />} />
        <StatCard label="Paid" value={stats.paid} icon={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard label="Pay at location" value={stats.venue} icon={<MapPin className="h-5 w-5" />} />
        <StatCard label="Refunded" value={stats.refunded} icon={<RotateCcw className="h-5 w-5" />} />
      </div>

      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search booking or email..." />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'pay_at_venue', label: 'Pay at location' },
            { value: 'paid', label: 'Paid' },
            { value: 'refunded', label: 'Refunded' },
            { value: 'waived', label: 'Waived' },
          ]}
          className="sm:w-52"
        />
      </Card>

      <Card>
        <DataTable columns={columns} data={rows} rowKey={(p) => p.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>
    </div>
  )
}
