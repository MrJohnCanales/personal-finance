import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogIn,
  Settings,
  Wallet,
} from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { cn } from '@/lib/utils'

const navigation = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/reports', label: 'Reports', icon: ChartNoAxesCombined },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[240px_1fr]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside className="contents md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-r md:border-border md:bg-card md:p-5">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-5 py-4 md:border-0 md:px-0 md:pb-9">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight"
          >
            <span className="rounded-lg bg-primary p-2 text-primary-foreground">
              <Wallet size={20} aria-hidden="true" />
            </span>
            Personal Finance
          </Link>
          <Link
            to="/login"
            aria-label="Sign in"
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted md:hidden"
          >
            <LogIn size={20} />
          </Link>
        </header>
        <nav
          aria-label="Main navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 border-t border-border bg-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:flex md:flex-col md:border-0 md:p-0"
        >
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium text-muted-foreground hover:bg-muted md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm',
                  isActive && 'bg-muted text-primary',
                )
              }
            >
              <Icon size={21} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/login"
          className="mt-auto hidden items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-muted-foreground hover:bg-muted md:flex"
        >
          <LogIn size={20} aria-hidden="true" />
          Sign in
        </Link>
      </aside>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl px-5 pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-10 md:py-10"
      >
        <Outlet />
      </main>
    </div>
  )
}
