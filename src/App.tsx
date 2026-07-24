import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from '@/contexts/AuthContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { AdminOnlyRoute } from '@/components/layout/AdminOnlyRoute'

const LoginPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.LoginPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage })),
)
const DashboardPage = lazy(() =>
  import('@/pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const EventsPage = lazy(() =>
  import('@/pages/events/EventsPage').then((m) => ({ default: m.EventsPage })),
)
const CategoriesPage = lazy(() =>
  import('@/pages/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
)
const OrganizersPage = lazy(() =>
  import('@/pages/organizers/OrganizersPage').then((m) => ({ default: m.OrganizersPage })),
)
const UsersPage = lazy(() =>
  import('@/pages/users/UsersPage').then((m) => ({ default: m.UsersPage })),
)
const BookingsPage = lazy(() =>
  import('@/pages/bookings/BookingsPage').then((m) => ({ default: m.BookingsPage })),
)
const TicketsPage = lazy(() =>
  import('@/pages/tickets/TicketsPage').then((m) => ({ default: m.TicketsPage })),
)
const PaymentsPage = lazy(() =>
  import('@/pages/payments/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
)
const CouponsPage = lazy(() =>
  import('@/pages/coupons/CouponsPage').then((m) => ({ default: m.CouponsPage })),
)
const ReportsPage = lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)
const ReviewsPage = lazy(() =>
  import('@/pages/reviews/ReviewsPage').then((m) => ({ default: m.ReviewsPage })),
)
const NotificationsPage = lazy(() =>
  import('@/pages/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
)
const CmsPage = lazy(() =>
  import('@/pages/cms/CmsPage').then((m) => ({ default: m.CmsPage })),
)
const MediaPage = lazy(() =>
  import('@/pages/media/MediaPage').then((m) => ({ default: m.MediaPage })),
)
const SettingsPage = lazy(() =>
  import('@/pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)
const ProfilePage = lazy(() =>
  import('@/pages/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const ActivityLogsPage = lazy(() =>
  import('@/pages/activity-logs/ActivityLogsPage').then((m) => ({
    default: m.ActivityLogsPage,
  })),
)
const ScanPage = lazy(() =>
  import('@/pages/scan/ScanPage').then((m) => ({ default: m.ScanPage })),
)
const LiveCheckInPage = lazy(() =>
  import('@/pages/scan/LiveCheckInPage').then((m) => ({ default: m.LiveCheckInPage })),
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function AuthLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-brand-500 border-r-transparent" />
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/login"
                element={
                  <Suspense fallback={<AuthLoader />}>
                    <LoginPage />
                  </Suspense>
                }
              />
              <Route
                path="/forgot-password"
                element={
                  <Suspense fallback={<AuthLoader />}>
                    <ForgotPasswordPage />
                  </Suspense>
                }
              />
              <Route
                path="/reset-password"
                element={
                  <Suspense fallback={<AuthLoader />}>
                    <ResetPasswordPage />
                  </Suspense>
                }
              />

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
