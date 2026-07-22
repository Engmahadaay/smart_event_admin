import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Skeleton } from '@/components/ui/Card'

/** Routes only admins may open. Organizers are redirected home. */
export function AdminOnlyRoute() {
  const { isAdmin, loading, isAuthenticated } = useAuth()

  if (loading) {
    return (
      <div className="p-6">
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }

  if (!isAuthenticated || !isAdmin) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
