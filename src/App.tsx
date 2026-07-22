import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from '@/contexts/AuthContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { AdminOnlyRoute } from '@/components/layout/AdminOnlyRoute'
import { LoginPage, ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/AuthPages'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { EventsPage } from '@/pages/events/EventsPage'
import { CategoriesPage } from '@/pages/categories/CategoriesPage'
import { OrganizersPage } from '@/pages/organizers/OrganizersPage'
import { UsersPage } from '@/pages/users/UsersPage'
import { BookingsPage } from '@/pages/bookings/BookingsPage'
import { TicketsPage } from '@/pages/tickets/TicketsPage'
import { PaymentsPage } from '@/pages/payments/PaymentsPage'
import { CouponsPage } from '@/pages/coupons/CouponsPage'
import { ReportsPage } from '@/pages/reports/ReportsPage'
import { ReviewsPage } from '@/pages/reviews/ReviewsPage'
import { NotificationsPage } from '@/pages/notifications/NotificationsPage'
import { CmsPage } from '@/pages/cms/CmsPage'
import { MediaPage } from '@/pages/media/MediaPage'
import { SettingsPage } from '@/pages/settings/SettingsPage'
import { ProfilePage } from '@/pages/profile/ProfilePage'
import { ActivityLogsPage } from '@/pages/activity-logs/ActivityLogsPage'
import { ScanPage } from '@/pages/scan/ScanPage'
import { LiveCheckInPage } from '@/pages/scan/LiveCheckInPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AdminLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="events" element={<EventsPage />} />
                  <Route path="tickets" element={<TicketsPage />} />
                  <Route path="scan" element={<ScanPage />} />
                  <Route path="reviews" element={<ReviewsPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="profile" element={<ProfilePage />} />

                  <Route element={<AdminOnlyRoute />}>
                    <Route path="categories" element={<CategoriesPage />} />
                    <Route path="organizers" element={<OrganizersPage />} />
                    <Route path="users" element={<UsersPage />} />
                    <Route path="bookings" element={<BookingsPage />} />
                    <Route path="check-ins" element={<LiveCheckInPage />} />
                    <Route path="payments" element={<PaymentsPage />} />
                    <Route path="coupons" element={<CouponsPage />} />
                    <Route path="reports" element={<ReportsPage />} />
                    <Route path="cms" element={<CmsPage />} />
                    <Route path="media" element={<MediaPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="activity-logs" element={<ActivityLogsPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              className: 'text-sm',
              style: {
                borderRadius: '12px',
                background: 'var(--toast-bg, #fff)',
                color: 'var(--toast-fg, #0f172a)',
              },
            }}
          />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
