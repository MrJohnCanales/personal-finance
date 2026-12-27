import { Navigate, Outlet } from 'react-router'
import { useAuth } from './auth-context'

export function ProtectedRoute() {
  const { session, loading } = useAuth()
  if (loading)
    return (
      <main className="p-8" role="status">
        Checking session…
      </main>
    )
  if (!session) return <Navigate to="/login" replace />
  return <Outlet key={session.user.id} />
}
