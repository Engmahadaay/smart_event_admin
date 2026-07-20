import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { slugify } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { ConfirmDialog, Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { Category } from '@/types/database'

export function CategoriesPage() {
  const { canWrite } = useAuth()
  const qc = useQueryClient()
  const table = useTableState()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [form, setForm] = useState({ name: '', description: '', icon: 'calendar' })
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const { data = [], isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('*').order('name')
      if (error) throw error
      return data as Category[]
    },
  })

  const filtered = useFilteredSorted(
    data,
    table.search,
    (c, q) => c.name.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        slug: slugify(form.name),
        description: form.description || null,
        icon: form.icon || 'calendar',
      }
      if (editing) {
        const { error } = await supabase.from('categories').update(payload).eq('id', editing.id)
        if (error) throw error
        await logActivity('category_updated', 'category', editing.id)
      } else {
        const { error } = await supabase.from('categories').insert(payload)
        if (error) throw error
        await logActivity('category_created', 'category')
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Category updated' : 'Category created')
      qc.invalidateQueries({ queryKey: ['categories'] })
      setOpen(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw error
      await logActivity('category_deleted', 'category', id)
    },
    onSuccess: () => {
      toast.success('Category deleted')
      qc.invalidateQueries({ queryKey: ['categories'] })
      setDeleteId(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const columns: Column<Category>[] = useMemo(
    () => [
      { key: 'name', header: 'Name', render: (c) => <span className="font-medium">{c.name}</span> },
      { key: 'slug', header: 'Slug', render: (c) => c.slug },
      { key: 'icon', header: 'Icon', render: (c) => c.icon || '—' },
      { key: 'description', header: 'Description', render: (c) => c.description || '—' },
      {
        key: 'actions',
        header: 'Actions',
        render: (c) =>
          canWrite ? (
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(c)
                  setForm({ name: c.name, description: c.description ?? '', icon: c.icon ?? 'calendar' })
                  setOpen(true)
                }}
              >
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
        title="Categories"
        description="Shared categories table used by the public website."
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setEditing(null)
                setForm({ name: '', description: '', icon: 'calendar' })
                setOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Add Category
            </Button>
          ) : undefined
        }
      />
      <Card className="p-4 mb-4">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search categories..." />
      </Card>
      <Card>
        <DataTable columns={columns} data={rows} rowKey={(c) => c.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Category' : 'Add Category'}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Icon" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
          <Textarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        title="Delete category?"
        message="Events linked to this category will keep their data but lose the category reference."
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </div>
  )
}
