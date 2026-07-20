import { Menu, Moon, Sun, LogOut, Bell } from 'lucide-react'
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

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 dark:border-white/5 bg-white/80 dark:bg-surface-900/80 backdrop-blur-xl">
      <div className="flex h-full items-center justify-between gap-3 px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="lg:hidden" onClick={onMenuClick}>
            <Menu className="h-5 w-5" />
          </Button>
          <div>
            <p className="text-sm font-medium">Welcome back{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}</p>
            <p className="text-xs text-slate-500 capitalize">{profile?.role?.replace('_', ' ')}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" aria-label="Notifications">
            <Bell className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <div className="mx-1 hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-2.5 py-1.5">
            <div className="h-7 w-7 rounded-lg bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 flex items-center justify-center text-xs font-semibold">
              {(profile?.full_name || profile?.email || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium truncate max-w-[120px]">
                {profile?.full_name || 'Admin'}
              </p>
              <p className="text-[10px] text-slate-500 truncate max-w-[120px]">{profile?.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void signOut()} aria-label="Logout">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
