import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Trash2, Upload, Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { useAuth } from '@/contexts/AuthContext'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/DataControls'

/** Uses the shared `event-assets` storage bucket (no separate media_files table). */
export function MediaPage() {
  const { canWrite, user } = useAuth()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null)
  const [deletePath, setDeletePath] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ['media-event-assets'],
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('event-assets').list('', {
        limit: 200,
        sortBy: { column: 'created_at', order: 'desc' },
      })
      if (error) throw error
      return (data ?? []).filter((f) => f.name && !f.name.endsWith('/'))
    },
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return data
    return data.filter((f) => f.name.toLowerCase().includes(q))
  }, [data, search])

  function publicUrl(name: string) {
    return supabase.storage.from('event-assets').getPublicUrl(name).data.publicUrl
  }

  async function onUpload(fileList: FileList | null) {
    if (!fileList?.length || !canWrite) return
    setUploading(true)
    try {
      for (const file of Array.from(fileList)) {
        const path = `${user?.id ?? 'admin'}/${Date.now()}-${file.name.replace(/\s+/g, '-')}`
        const { error } = await supabase.storage.from('event-assets').upload(path, file, { upsert: false })
        if (error) throw error
        await logActivity('media_uploaded', 'storage', undefined, { name: file.name, path })
      }
      toast.success('Upload complete')
      void refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  async function onDelete() {
    if (!deletePath) return
    const { error } = await supabase.storage.from('event-assets').remove([deletePath])
    if (error) toast.error(error.message)
    else {
      toast.success('File deleted')
      await logActivity('media_deleted', 'storage', undefined, { path: deletePath })
      setDeletePath(null)
      setPreview(null)
      void refetch()
      qc.invalidateQueries({ queryKey: ['media-event-assets'] })
    }
  }

  return (
    <div>
      <PageHeader
        title="Media Library"
        description="Shared event-assets storage bucket used by the public website."
        actions={
          canWrite ? (
            <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-brand-600 text-white text-sm font-medium cursor-pointer hover:bg-brand-700">
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading…' : 'Upload'}
              <input type="file" multiple className="hidden" disabled={uploading} onChange={(e) => void onUpload(e.target.files)} />
            </label>
          ) : undefined
        }
      />

      <Card className="p-4 mb-4">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search media..." />
        </div>
      </Card>

      {isLoading ? (
        <Card className="p-8 text-sm text-slate-500">Loading media…</Card>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">No files in event-assets yet.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((m) => {
            const url = publicUrl(m.name)
            const isImage = /\.(png|jpe?g|gif|webp|svg)$/i.test(m.name)
            return (
              <Card key={m.id ?? m.name} className="overflow-hidden group">
                <button type="button" className="block w-full text-left" onClick={() => setPreview({ name: m.name, url })}>
                  <div className="aspect-video bg-slate-100 dark:bg-white/5 flex items-center justify-center overflow-hidden">
                    {isImage ? (
                      <img src={url} alt={m.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <span className="text-sm text-slate-500">File</span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-medium truncate">{m.name}</p>
                  </div>
                </button>
                {canWrite && (
                  <div className="px-3 pb-3">
                    <Button variant="ghost" size="sm" onClick={() => setDeletePath(m.name)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" /> Delete
                    </Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button type="button" className="absolute inset-0 bg-slate-950/60" onClick={() => setPreview(null)} />
          <Card className="relative max-w-3xl w-full rounded-t-2xl sm:rounded-2xl p-4 page-enter safe-pb max-h-[92dvh] overflow-y-auto">
            <h3 className="font-semibold mb-3 truncate pr-8">{preview.name}</h3>
            <img src={preview.url} alt={preview.name} className="max-h-[70vh] w-full object-contain rounded-xl" />
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={!!deletePath}
        title="Delete file?"
        message="Removes the file from the shared event-assets bucket."
        danger
        onCancel={() => setDeletePath(null)}
        onConfirm={() => void onDelete()}
      />
    </div>
  )
}
