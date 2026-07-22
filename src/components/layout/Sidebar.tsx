import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  Tags,
  Building2,
  Users,
  Ticket,
  CreditCard,
  Percent,
  BarChart3,
  Star,
  Bell,
  LayoutTemplate,
  Image,
  Settings,
  ScrollText,
  UserCircle,
  ChevronLeft,
  ChevronRight,
  QrCode,
  ScanLine,
  Radio,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/events', label: 'Events', icon: CalendarDays },
  { to: '/categories', label: 'Categories', icon: Tags },
  { to: '/organizers', label: 'Organizers', icon: Building2 },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/bookings', label: 'Bookings', icon: Ticket },
  { to: '/tickets', label: 'Tickets', icon: QrCode },
  { to: '/scan', label: 'QR Scanner', icon: ScanLine },
  { to: '/check-ins', label: 'Live Check-ins', icon: Radio },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/coupons', label: 'Coupons', icon: Percent },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/reviews', label: 'Reviews', icon: Star },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/cms', label: 'CMS', icon: LayoutTemplate },
  { to: '/media', label: 'Media', icon: Image },
  { to: '/activity-logs', label: 'Activity Logs', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/profile', label: 'Profile', icon: UserCircle },
]

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={onMobileClose}
          aria-label="Close sidebar"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200/80 dark:border-white/5 bg-white dark:bg-surface-900 transition-all duration-300',
          collapsed ? 'w-[76px]' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center gap-3 px-4 border-b border-slate-100 dark:border-white/5">
          <div className="h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center font-display font-bold shadow-lg shadow-brand-600/25">
            S
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-display font-semibold truncate">Smart Event</p>
              <p className="text-[11px] text-slate-500 truncate">Admin Console</p>
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onMobileClose}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-100',
                  collapsed && 'justify-center px-2',
                )
              }
              title={collapsed ? item.label : undefined}
            >
              <item.icon className="shrink-0 h-[18px] w-[18px]" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={onToggle}
          className="hidden lg:flex m-2 items-center justify-center h-9 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </aside>
    </>
  )
}
