import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Check, EyeOff, Trash2, Star } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { formatDate } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { ConfirmDialog, Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { Review, ReviewStatus } from '@/types/database'

export function ReviewsPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [statusFilter, setStatusFilter] = useState('all')
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const { data = [], isLoading } = useQuery({
    queryKey: ['reviews'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reviews')
        .select('*, event:events(title), user:profiles(full_name, email)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Review[]
    },
  })

  const filtered = useFilteredSorted(
    data.filter((r) => statusFilter === 'all' || r.status === statusFilter),
    table.search,
    (r, q) =>
      (r.comment ?? '').toLowerCase().includes(q) ||
      ((r.event as { title?: string } | null)?.title ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ReviewStatus }) => {
      const { error } = await supabase.from('reviews').update({ status }).eq('id', id)
      if (error) throw error
      await logActivity(`review_${status}`, 'review', id)
    },
    onSuccess: () => {
      toast.success('Review updated')
      qc.invalidateQueries({ queryKey: ['reviews'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('reviews').delete().eq('id', id)
      if (error) throw error
      await logActivity('review_deleted', 'review', id)
    },
    onSuccess: () => {
      toast.success('Review deleted')
      qc.invalidateQueries({ queryKey: ['reviews'] })
      setDeleteId(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const columns: Column<Review>[] = useMemo(
    () => [
      {
        key: 'event',
        header: 'Event',
        render: (r) => (r.event as { title?: string } | null)?.title || '—',
      },
      {
        key: 'user',
        header: 'User',
        render: (r) => (r.user as { full_name?: string; email?: string } | null)?.full_name
          || (r.user as { email?: string } | null)?.email
          || '—',
      },
      {
        key: 'rating',
        header: 'Rating',
        render: (r) => (
          <span className="inline-flex items-center gap-1">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {r.rating}
          </span>
        ),
      },
      { key: 'comment', header: 'Comment', render: (r) => <span className="line-clamp-2 max-w-xs">{r.comment || '—'}</span> },
      { key: 'date', header: 'Date', render: (r) => formatDate(r.created_at) },
      { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} /> },
      {
        key: 'actions',
        header: 'Actions',
        render: (r) =>
          canWrite ? (
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => statusMutation.mutate({ id: r.id, status: 'approved' })}>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => statusMutation.mutate({ id: r.id, status: 'hidden' })}>
                <EyeOff className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDeleteId(r.id)}>
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canWrite, statusMutation],
  )

  return (
    <div>
      <PageHeader title="Reviews & Ratings" description="Moderate event reviews before they go public." />
      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search reviews..." />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'hidden', label: 'Hidden' },
          ]}
          className="sm:w-48"
        />
      </Card>
      <Card>
        <DataTable columns={columns} data={rows} rowKey={(r) => r.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>
      <ConfirmDialog open={!!deleteId} title="Delete review?" message="This permanently removes the review." danger loading={deleteMutation.isPending} onCancel={() => setDeleteId(null)} onConfirm={() => deleteId && deleteMutation.mutate(deleteId)} />
    </div>
  )
}
