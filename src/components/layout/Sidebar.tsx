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
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/Button'

type NavItem = {
  to: string
  label: string
  icon: typeof LayoutDashboard
  roles: Array<'admin' | 'organizer'>
}

const nav: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'organizer'] },
  { to: '/events', label: 'Events', icon: CalendarDays, roles: ['admin', 'organizer'] },
  { to: '/scan', label: 'QR Scanner', icon: ScanLine, roles: ['admin', 'organizer'] },
  { to: '/tickets', label: 'Tickets', icon: QrCode, roles: ['admin', 'organizer'] },
  { to: '/reviews', label: 'Reviews', icon: Star, roles: ['admin', 'organizer'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'organizer'] },
  { to: '/categories', label: 'Categories', icon: Tags, roles: ['admin'] },
  { to: '/organizers', label: 'Organizers', icon: Building2, roles: ['admin'] },
  { to: '/users', label: 'Users', icon: Users, roles: ['admin'] },
  { to: '/bookings', label: 'Bookings', icon: Ticket, roles: ['admin'] },
  { to: '/check-ins', label: 'Live Check-ins', icon: Radio, roles: ['admin'] },
  { to: '/payments', label: 'Payments', icon: CreditCard, roles: ['admin'] },
  { to: '/coupons', label: 'Coupons', icon: Percent, roles: ['admin'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['admin'] },
  { to: '/cms', label: 'CMS', icon: LayoutTemplate, roles: ['admin'] },
  { to: '/media', label: 'Media', icon: Image, roles: ['admin'] },
  { to: '/activity-logs', label: 'Activity Logs', icon: ScrollText, roles: ['admin'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
  { to: '/profile', label: 'Profile', icon: UserCircle, roles: ['admin', 'organizer'] },
]

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  const { isAdmin, profile } = useAuth()
  const role = isAdmin ? 'admin' : profile?.role === 'organizer' ? 'organizer' : null
  const items = nav.filter((item) => role && item.roles.includes(role))

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
          onClick={onMobileClose}
          aria-label="Close menu"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[min(18rem,88vw)] flex-col border-r border-slate-200/80 dark:border-white/5 bg-white dark:bg-surface-900 transition-transform duration-300 ease-out lg:transition-[width,transform]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          'lg:translate-x-0',
          collapsed ? 'lg:w-[76px]' : 'lg:w-64',
        )}
      >
        <div className="flex h-14 sm:h-16 items-center gap-3 px-3 sm:px-4 border-b border-slate-100 dark:border-white/5">
          <div className="h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center font-display font-bold shadow-lg shadow-brand-600/25">
            S
          </div>
          <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
            <p className="font-display font-semibold truncate text-sm sm:text-base">Smart Event</p>
            <p className="text-[11px] text-slate-500 truncate">
              {isAdmin ? 'Admin Console' : 'Organizer Console'}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden touch-target shrink-0"
            onClick={onMobileClose}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain py-3 px-2 space-y-0.5 safe-pb">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onMobileClose}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-100',
                  collapsed && 'lg:justify-center lg:px-2',
                )
              }
              title={collapsed ? item.label : undefined}
            >
              <item.icon className="shrink-0 h-5 w-5" />
              <span className={cn('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={onToggle}
          className="hidden lg:flex m-2 items-center justify-center h-10 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </aside>
    </>
  )
}
