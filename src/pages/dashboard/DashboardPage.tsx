import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  CalendarDays,
  Users,
  Building2,
  Ticket,
  DollarSign,
  Clock,
  CheckCircle2,
  PlayCircle,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate } from '@/lib/utils'
import { Badge, Card, PageHeader, Skeleton, StatCard } from '@/components/ui/Card'
import type { Booking, Event } from '@/types/database'

const PIE_COLORS = ['#0d9f7a', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b']

export function DashboardPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const [
        eventsRes,
        usersRes,
        organizersRes,
        bookingsRes,
        ticketsRes,
        statsRes,
        categoriesRes,
      ] = await Promise.all([
        supabase.from('events').select('*'),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'organizer'),
        supabase
          .from('bookings')
          .select('*, user:profiles(full_name, email), event:events(title, category_id)')
          .order('booked_at', { ascending: false }),
        supabase.from('tickets').select('id, status, event_id, created_at, unit_price'),
        supabase.from('platform_stats').select('*').maybeSingle(),
        supabase.from('categories').select('id, name'),
      ])

      const events = (eventsRes.data ?? []) as Event[]
      const bookings = (bookingsRes.data ?? []) as Booking[]
      const tickets = ticketsRes.data ?? []
      const categories = categoriesRes.data ?? []

      const upcoming = events.filter((e) => e.status === 'upcoming').length
      const ongoing = events.filter((e) => e.status === 'ongoing').length
      const completed = events.filter((e) => e.status === 'completed').length
      const ticketsSold = tickets.filter((t) => t.status !== 'cancelled').length
      const revenue =
        Number(statsRes.data?.booking_revenue) ||
        bookings
          .filter((b) => b.status === 'confirmed')
          .reduce((sum, b) => sum + Number(b.total_amount), 0)
      const pendingPayments = bookings.filter((b) => b.payment_status === 'pay_at_venue').length

      const months = Array.from({ length: 6 }, (_, i) => {
        const d = new Date()
        d.setMonth(d.getMonth() - (5 - i))
        return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString('en', { month: 'short' }) }
      })

      const monthlySales = months.map((m) => {
        const monthBookings = bookings.filter((b) => {
          const d = new Date(b.booked_at)
          return `${d.getFullYear()}-${d.getMonth()}` === m.key
        })
        const monthTickets = tickets.filter((t) => {
          const d = new Date(t.created_at)
          return `${d.getFullYear()}-${d.getMonth()}` === m.key && t.status !== 'cancelled'
        })
        return {
          month: m.label,
          tickets: monthTickets.length,
          revenue: monthBookings
            .filter((b) => b.status === 'confirmed')
            .reduce((s, b) => s + Number(b.total_amount), 0),
          bookings: monthBookings.length,
        }
      })

      const eventPopularity = events
        .map((e) => ({
          name: e.title.length > 18 ? `${e.title.slice(0, 18)}…` : e.title,
          sold: tickets.filter((t) => t.event_id === e.id && t.status !== 'cancelled').length,
        }))
        .sort((a, b) => b.sold - a.sold)
        .slice(0, 5)

      const categoryDist = categories
        .map((c) => ({
          name: c.name,
          value: events.filter((e) => e.category_id === c.id).length,
        }))
        .filter((c) => c.value > 0)

      return {
        totalEvents: events.length,
        upcoming,
        ongoing,
        completed,
        totalUsers: usersRes.count ?? 0,
        totalOrganizers: organizersRes.count ?? 0,
        totalBookings: bookings.length,
        ticketsSold,
        revenue,
        pendingPayments,
        recentBookings: bookings.slice(0, 6),
        recentEvents: [...events]
          .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
          .slice(0, 5),
        monthlySales,
        eventPopularity,
        categoryDist,
      }
    },
  })

  // Realtime sync with website writes
  useEffect(() => {
    const channel = supabase
      .channel('admin-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => void refetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => void refetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => void refetch())
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [refetch])

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Live data from the shared ticket booking database (same as the public website)."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Events" value={data.totalEvents} icon={<CalendarDays className="h-5 w-5" />} />
        <StatCard label="Upcoming" value={data.upcoming} icon={<Clock className="h-5 w-5" />} />
        <StatCard label="Ongoing" value={data.ongoing} icon={<PlayCircle className="h-5 w-5" />} />
        <StatCard label="Completed" value={data.completed} icon={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard label="Total Users" value={data.totalUsers} icon={<Users className="h-5 w-5" />} />
        <StatCard label="Organizers" value={data.totalOrganizers} icon={<Building2 className="h-5 w-5" />} />
        <StatCard label="Tickets Sold" value={data.ticketsSold} icon={<Ticket className="h-5 w-5" />} />
        <StatCard
          label="Booking Revenue"
          value={formatCurrency(data.revenue)}
          icon={<DollarSign className="h-5 w-5" />}
          trend={`${data.pendingPayments} pay-at-location`}
        />
      </div>

      <div className="mt-4 sm:mt-6 grid gap-3 sm:gap-4 xl:grid-cols-3">
        <Card className="p-4 sm:p-5 xl:col-span-2 min-w-0">
          <h3 className="font-display font-semibold mb-3 sm:mb-4 text-base sm:text-lg">Monthly Ticket Sales & Revenue</h3>
          <div className="h-52 sm:h-64 lg:h-72 -mx-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlySales} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="ticketsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0d9f7a" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#0d9f7a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} width={40} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="tickets" stroke="#0d9f7a" fill="url(#ticketsGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="revenue" stroke="#0ea5e9" fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 min-w-0">
          <h3 className="font-display font-semibold mb-3 sm:mb-4 text-base sm:text-lg">Event Categories</h3>
          <div className="h-52 sm:h-64 lg:h-72">
            {data.categoryDist.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.categoryDist}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="35%"
                    outerRadius="70%"
                    paddingAngle={3}
                  >
                    {data.categoryDist.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">No category data</div>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-3 sm:mt-4 grid gap-3 sm:gap-4 xl:grid-cols-2">
        <Card className="p-4 sm:p-5 min-w-0">
          <h3 className="font-display font-semibold mb-3 sm:mb-4 text-base sm:text-lg">Booking Trends</h3>
          <div className="h-48 sm:h-56 lg:h-64 -mx-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlySales} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} width={40} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="bookings" fill="#0d9f7a" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 min-w-0">
          <h3 className="font-display font-semibold mb-3 sm:mb-4 text-base sm:text-lg">Most Popular Events</h3>
          <div className="h-48 sm:h-56 lg:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.eventPopularity}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={88}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip />
                <Bar dataKey="sold" fill="#0ea5e9" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-3 sm:mt-4 grid gap-3 sm:gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-slate-100 dark:border-white/5">
            <h3 className="font-display font-semibold text-base sm:text-lg">Recent Bookings</h3>
          </div>
          <div className="divide-y divide-slate-50 dark:divide-white/5">
            {data.recentBookings.length === 0 && (
              <p className="p-4 sm:p-5 text-sm text-slate-500">No bookings yet</p>
            )}
            {data.recentBookings.map((b) => (
              <div key={b.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{b.booking_number}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {b.buyer_name} · {(b.event as { title?: string } | null)?.title || 'Event'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-medium">{formatCurrency(Number(b.total_amount))}</p>
                  <Badge status={b.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="min-w-0">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-slate-100 dark:border-white/5">
            <h3 className="font-display font-semibold text-base sm:text-lg">Recent Events</h3>
          </div>
          <div className="divide-y divide-slate-50 dark:divide-white/5">
            {data.recentEvents.length === 0 && (
              <p className="p-4 sm:p-5 text-sm text-slate-500">No events yet</p>
            )}
            {data.recentEvents.map((e) => (
              <div key={e.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{e.title}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {formatDate(e.starts_at)} · {e.venue}
                  </p>
                </div>
                <Badge status={e.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
