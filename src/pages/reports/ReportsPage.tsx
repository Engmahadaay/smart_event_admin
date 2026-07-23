import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { downloadBlob, formatCurrency, formatDate, toCsv } from '@/lib/utils'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'

type ReportType = 'tickets' | 'revenue' | 'events' | 'users' | 'organizers' | 'payments'

export function ReportsPage() {
  const [type, setType] = useState<ReportType>('tickets')

  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ['report', type],
    queryFn: async () => {
      if (type === 'tickets') {
        const { data, error } = await supabase
          .from('tickets')
          .select('ticket_number, ticket_type_name, attendee_name, unit_price, status, created_at, event:events(title)')
          .order('created_at', { ascending: false })
        if (error) throw error
        return (data ?? []).map((t) => ({
          ticket_number: t.ticket_number,
          event: (t.event as { title?: string } | null)?.title,
          type: t.ticket_type_name,
          attendee: t.attendee_name,
          price: t.unit_price,
          status: t.status,
          date: formatDate(t.created_at),
        }))
      }
      if (type === 'revenue' || type === 'payments') {
        const { data, error } = await supabase
          .from('bookings')
          .select('booking_number, buyer_email, total_amount, status, payment_status, payment_method, booked_at, event:events(title)')
          .order('booked_at', { ascending: false })
        if (error) throw error
        return (data ?? []).map((b) => ({
          booking_number: b.booking_number,
          event: (b.event as { title?: string } | null)?.title,
          buyer: b.buyer_email,
          total: b.total_amount,
          status: b.status,
          payment_status: b.payment_status,
          payment_method: b.payment_method,
          date: formatDate(b.booked_at),
        }))
      }
      if (type === 'events') {
        const { data, error } = await supabase
          .from('events')
          .select('title, status, starts_at, venue, capacity, seats_taken, organizer_name')
        if (error) throw error
        return (data ?? []).map((e) => ({
          ...e,
          starts_at: formatDate(e.starts_at),
        }))
      }
      if (type === 'users') {
        const { data, error } = await supabase.from('profiles').select('full_name, email, role, organization, created_at')
        if (error) throw error
        return (data ?? []).map((u) => ({ ...u, created_at: formatDate(u.created_at) }))
      }
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, email, organization, phone, created_at')
        .eq('role', 'organizer')
      if (error) throw error
      return (data ?? []).map((o) => ({ ...o, created_at: formatDate(o.created_at) }))
    },
  })

  const summary = useMemo(() => {
    if (type === 'tickets') {
      return {
        rows: data.length,
        tickets: data.length,
        revenue: data.reduce((s, r) => s + Number((r as { price?: number }).price || 0), 0),
      }
    }
    if (type === 'revenue' || type === 'payments') {
      return {
        rows: data.length,
        tickets: 0,
        revenue: data.reduce((s, r) => s + Number((r as { total?: number }).total || 0), 0),
      }
    }
    return { revenue: 0, tickets: 0, rows: data.length }
  }, [data, type])

  function exportCsv() {
    downloadBlob(toCsv(data as Record<string, unknown>[]), `${type}-report.csv`, 'text/csv;charset=utf-8')
    toast.success('CSV exported')
  }

  function exportExcel() {
    downloadBlob('\uFEFF' + toCsv(data as Record<string, unknown>[]), `${type}-report.xls`, 'application/vnd.ms-excel')
    toast.success('Excel exported')
  }

  function exportPdf() {
    const html = `<!DOCTYPE html><html><head><title>${type} report</title>
      <style>body{font-family:Segoe UI,sans-serif;padding:24px}table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#0d9f7a;color:#fff}</style></head><body>
      <h1>${type.toUpperCase()} Report</h1><p>Generated ${new Date().toLocaleString()}</p>
      <table><thead><tr>${Object.keys(data[0] || {}).map((k) => `<th>${k}</th>`).join('')}</tr></thead>
      <tbody>${data.map((row) => `<tr>${Object.values(row as object).map((v) => `<td>${v ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>
      </body></html>`
    const w = window.open('', '_blank')
    if (!w) {
      toast.error('Popup blocked')
      return
    }
    w.document.write(html)
    w.document.close()
    w.focus()
    w.print()
    toast.success('PDF print dialog opened')
  }

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        description="Reports read from the shared website tables."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={!data.length}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={exportExcel} disabled={!data.length}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={exportPdf} disabled={!data.length}><FileText className="h-4 w-4" /> PDF</Button>
          </>
        }
      />

      <Card className="p-4 mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Select
          label="Report type"
          value={type}
          onChange={(e) => setType(e.target.value as ReportType)}
          options={[
            { value: 'tickets', label: 'Ticket Sales Report' },
            { value: 'revenue', label: 'Revenue Report' },
            { value: 'events', label: 'Event Report' },
            { value: 'users', label: 'User Report' },
            { value: 'organizers', label: 'Organizer Report' },
            { value: 'payments', label: 'Payment Report' },
          ]}
          className="sm:w-72"
        />
        <Button variant="secondary" onClick={() => void refetch()}>Refresh</Button>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3 mb-4">
        <Card className="p-4"><p className="text-sm text-slate-500">Rows</p><p className="text-2xl font-semibold font-display">{summary.rows}</p></Card>
        <Card className="p-4"><p className="text-sm text-slate-500">Tickets</p><p className="text-2xl font-semibold font-display">{summary.tickets || '—'}</p></Card>
        <Card className="p-4"><p className="text-sm text-slate-500">Revenue</p><p className="text-2xl font-semibold font-display">{summary.revenue ? formatCurrency(summary.revenue) : '—'}</p></Card>
      </div>

      <Card className="min-w-0 overflow-x-auto overscroll-x-contain">
        {isLoading ? (
          <div className="p-8 text-sm text-slate-500">Loading report…</div>
        ) : data.length === 0 ? (
          <div className="p-8 text-sm text-slate-500">No data for this report.</div>
        ) : (
          <table className="w-full min-w-[560px] text-sm text-left">
            <thead>
              <tr className="border-b border-slate-100 dark:border-white/5 text-slate-500">
                {Object.keys(data[0] as object).map((k) => (
                  <th key={k} className="px-3 sm:px-4 py-3 font-medium whitespace-nowrap capitalize">
                    {k.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.slice(0, 100).map((row, i) => (
                <tr key={i} className="border-b border-slate-50 dark:border-white/[0.03]">
                  {Object.values(row as object).map((v, j) => (
                    <td key={j} className="px-3 sm:px-4 py-2.5 whitespace-nowrap">{String(v ?? '—')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
