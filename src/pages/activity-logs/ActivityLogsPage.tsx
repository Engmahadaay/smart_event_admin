import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/utils'
import { Card, PageHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Pagination, SearchBar } from '@/components/ui/DataControls'
import { paginate, useFilteredSorted, useTableState } from '@/hooks/useTableState'
import type { ActivityLog } from '@/types/database'

export function ActivityLogsPage() {
  const table = useTableState(15)

  const { data = [], isLoading } = useQuery({
    queryKey: ['activity-logs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*, actor:profiles(full_name, email)')
        .order('created_at', { ascending: false })
        .limit(500)
      if (error) throw error
      return data as ActivityLog[]
    },
  })

  const filtered = useFilteredSorted(
    data,
    table.search,
    (log, q) =>
      log.action.toLowerCase().includes(q) ||
      (log.entity_type ?? '').toLowerCase().includes(q) ||
      ((log.actor as { email?: string } | null)?.email ?? '').toLowerCase().includes(q),
    table.sortKey,
    table.sortDir,
  )
  const { rows, total } = paginate(filtered, table.page, table.pageSize)

  const columns: Column<ActivityLog>[] = useMemo(
    () => [
      {
        key: 'time',
        header: 'Time',
        render: (l) => formatDateTime(l.created_at),
      },
      {
        key: 'actor',
        header: 'Actor',
        render: (l) =>
          (l.actor as { full_name?: string; email?: string } | null)?.full_name ||
          (l.actor as { email?: string } | null)?.email ||
          'System',
      },
      {
        key: 'action',
        header: 'Action',
        render: (l) => <span className="font-mono text-xs">{l.action}</span>,
      },
      {
        key: 'entity',
        header: 'Entity',
        render: (l) => (
          <span className="text-sm">
            {l.entity_type || '—'}
            {l.entity_id ? (
              <span className="block text-xs text-slate-500 font-mono truncate max-w-[140px]">
                {l.entity_id}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        key: 'details',
        header: 'Details',
        render: (l) => (
          <span className="text-xs text-slate-500 max-w-xs truncate block">
            {l.details ? JSON.stringify(l.details) : '—'}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div>
      <PageHeader
        title="Activity Logs"
        description="Audit trail for admin logins, event updates, bookings, payments, and user actions."
      />
      <Card className="p-4 mb-4">
        <SearchBar value={table.search} onChange={table.setSearch} placeholder="Search actions, actors, entities..." />
      </Card>
      <Card>
        <DataTable columns={columns} data={rows} rowKey={(l) => l.id} loading={isLoading} />
        <div className="px-4 pb-4">
          <Pagination page={table.page} pageSize={table.pageSize} total={total} onPageChange={table.setPage} />
        </div>
      </Card>
    </div>
  )
}
