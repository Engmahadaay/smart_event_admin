import { Menu, Moon, Sun, LogOut, Bell } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { Button } from '@/components/ui/Button'

interface HeaderProps {
  onMenuClick: () => void
  title?: string
}

export function Header({ onMenuClick }: HeaderProps) {
  const { profile, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-slate-200/80 dark:border-white/5 bg-white/85 dark:bg-surface-900/85 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
      <div className="flex h-full items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden touch-target shrink-0"
            onClick={onMenuClick}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              <span className="sm:hidden">Hi{firstName ? `, ${firstName}` : ''}</span>
              <span className="hidden sm:inline">
                Welcome back{firstName ? `, ${firstName}` : ''}
              </span>
            </p>
            <p className="truncate text-xs text-slate-500 capitalize">
              {profile?.role?.replace('_', ' ')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="touch-target"
            aria-label="Notifications"
            onClick={() => navigate('/notifications')}
          >
            <Bell className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="touch-target"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <div className="mx-1 hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-2.5 py-1.5">
            <div className="h-7 w-7 rounded-lg bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 flex items-center justify-center text-xs font-semibold">
              {(profile?.full_name || profile?.email || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium truncate max-w-[100px] lg:max-w-[140px]">
                {profile?.full_name || 'Admin'}
              </p>
              <p className="text-[10px] text-slate-500 truncate max-w-[100px] lg:max-w-[140px]">
                {profile?.email}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="touch-target"
            onClick={() => void signOut()}
            aria-label="Logout"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
