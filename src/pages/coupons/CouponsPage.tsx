import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { formatDate } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { ConfirmDialog, Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { Coupon } from '@/types/database'

export function CouponsPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Coupon | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState({
    code: '',
    description: '',
    discount_percent: 10,
    usage_limit: 100,
    expires_at: '',
    is_active: true,
  })

  const { data = [], isLoading } = useQuery({
    queryKey: ['coupons'],
    queryFn: async () => {
      const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as Coupon[]
    },
  })

  const filtered = useFilteredSorted(
    data,
    table.search,
    (c, q) => c.code.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description || null,
        discount_percent: form.discount_percent,
        usage_limit: form.usage_limit || null,
        expires_at: form.expires_at || null,
        is_active: form.is_active,
      }
      if (editing) {
        const { error } = await supabase.from('coupons').update(payload).eq('id', editing.id)
        if (error) throw error
        await logActivity('coupon_updated', 'coupon', editing.id)
      } else {
        const { error } = await supabase.from('coupons').insert(payload)
        if (error) throw error
        await logActivity('coupon_created', 'coupon')
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Coupon updated' : 'Coupon created')
      qc.invalidateQueries({ queryKey: ['coupons'] })
      setOpen(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('coupons').delete().eq('id', id)
      if (error) throw error
      await logActivity('coupon_deleted', 'coupon', id)
    },
    onSuccess: () => {
      toast.success('Coupon deleted')
      qc.invalidateQueries({ queryKey: ['coupons'] })
      setDeleteId(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const columns: Column<Coupon>[] = useMemo(
    () => [
      { key: 'code', header: 'Code', render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
      { key: 'discount', header: 'Discount', render: (c) => `${c.discount_percent}%` },
      { key: 'usage', header: 'Usage', render: (c) => `${c.used_count}${c.usage_limit != null ? ` / ${c.usage_limit}` : ''}` },
      { key: 'expires', header: 'Expires', render: (c) => formatDate(c.expires_at) },
      { key: 'status', header: 'Status', render: (c) => <Badge status={c.is_active ? 'active' : 'suspended'}>{c.is_active ? 'Active' : 'Inactive'}</Badge> },
      {
        key: 'actions',
        header: 'Actions',
        render: (c) =>
          canWrite ? (
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => {
                setEditing(c)
                setForm({
                  code: c.code,
                  description: c.description ?? '',
                  discount_percent: Number(c.discount_percent),
                  usage_limit: c.usage_limit ?? 0,
                  expires_at: c.expires_at?.slice(0, 16) ?? '',
                  is_active: c.is_active,
                })
                setOpen(true)
              }}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDeleteId(c.id)}>
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canWrite],
  )

  return (
    <div>
      <PageHeader
        title="Coupons"
        description="Create discount codes with usage limits and expiry dates."
        actions={canWrite ? (
          <Button onClick={() => { setEditing(null); setForm({ code: '', description: '', discount_percent: 10, usage_limit: 100, expires_at: '', is_active: true }); setOpen(true) }}>
            <Plus className="h-4 w-4" /> Create Coupon
          </Button>
        ) : undefined}
      />
      <Card className="p-4 mb-4">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search coupons..." />
      </Card>
      <Card>
        <DataTable columns={columns} data={rows} rowKey={(c) => c.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit Coupon' : 'Create Coupon'} footer={
        <>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>Save</Button>
        </>
      }>
        <div className="space-y-4">
          <Input label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <Textarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input label="Discount %" type="number" min={1} max={100} value={form.discount_percent} onChange={(e) => setForm({ ...form, discount_percent: Number(e.target.value) })} />
          <Input label="Usage Limit" type="number" min={0} value={form.usage_limit} onChange={(e) => setForm({ ...form, usage_limit: Number(e.target.value) })} />
          <Input label="Expiry Date" type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Active
          </label>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteId} title="Delete coupon?" message="This coupon will no longer be usable." danger loading={deleteMutation.isPending} onCancel={() => setDeleteId(null)} onConfirm={() => deleteId && deleteMutation.mutate(deleteId)} />
    </div>
  )
}
