import { useLocale } from '@/app/locale-context'
import { Link, Navigate, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { TransactionsPage } from '@/features/transactions/transactions-page'
import { CategoriesPage } from '@/features/categories/categories-page'
import { ReportsPage } from '@/features/reports/reports-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { LoginPage } from '@/features/auth/login-page'
import { FinancesLayout } from '@/features/finances/finances-layout'
import { AccountRequired } from '@/features/finances/account-required'
import { AccountsPage } from '@/features/finances/accounts-page'
import { BudgetsPage } from '@/features/finances/budgets-page'
import { RecurringPage } from '@/features/finances/recurring-page'
import { SavingsPage } from '@/features/finances/savings-page'

import { ProtectedRoute } from '@/features/auth/protected-route'
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page'
import { ConfirmPage } from '@/features/auth/confirm-page'
import { UpdatePasswordPage } from '@/features/auth/update-password-page'

export function AppRoutes() {
  const { t } = useLocale()
  return (
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<AccountRequired />}>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route
              path="transactions/categories"
              element={<CategoriesPage />}
            />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="finances" element={<FinancesLayout />}>
              <Route index element={<Navigate to="accounts" replace />} />
              <Route path="accounts" element={<AccountsPage />} />
              <Route path="budgets" element={<BudgetsPage />} />
              <Route path="recurring" element={<RecurringPage />} />
              <Route path="savings" element={<SavingsPage />} />
              <Route
                path="goals"
                element={<Navigate to="/finances/savings" replace />}
              />
            </Route>
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="forgot-password" element={<ForgotPasswordPage />} />

      <Route path="auth/confirm" element={<ConfirmPage />} />

      <Route path="update-password" element={<UpdatePasswordPage />} />

      <Route path="login" element={<LoginPage />} />
      <Route
        path="*"
        element={
          <main className="p-8">
            <h1 className="mb-4 text-2xl font-semibold">
              {t('Page not found')}
            </h1>
            <Link to="/" className="text-primary underline">
              {t('Return to dashboard')}
            </Link>
          </main>
        }
      />
    </Routes>
  )
}
