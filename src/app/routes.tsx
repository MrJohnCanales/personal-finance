import { Link, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { TransactionsPage } from '@/features/transactions/transactions-page'
import { ReportsPage } from '@/features/reports/reports-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { LoginPage } from '@/features/auth/login-page'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="login" element={<LoginPage />} />
      <Route
        path="*"
        element={
          <main className="p-8">
            <h1 className="mb-4 text-2xl font-semibold">Page not found</h1>
            <Link to="/" className="text-primary underline">
              Return to dashboard
            </Link>
          </main>
        }
      />
    </Routes>
  )
}
