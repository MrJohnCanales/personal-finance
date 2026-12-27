import { useLocale } from '@/app/locale-context'
import { Navigate, Outlet } from 'react-router'
import { useAuth } from './auth-context'

export function ProtectedRoute() {
  const { t } = useLocale()
  const { session, loading } = useAuth()
  if (loading)
    return (
      <main className="p-8" role="status">
        {t('Checking session…')}
      </main>
    )
  if (!session) return <Navigate to="/login" replace />
  return <Outlet key={session.user.id} />
}
