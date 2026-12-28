import { useLocale } from '@/app/locale-context'
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  Settings,
  Wallet,
  Landmark,
  Plus,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { cn } from '@/lib/utils'
import type { Message } from '@/lib/i18n'

const navigation = [
  { to: '/', label: 'Dashboard', mobile: 'Home', icon: LayoutDashboard },
  {
    to: '/transactions',
    label: 'Transactions',
    mobile: 'Activity',
    icon: ArrowLeftRight,
  },
  {
    to: '/reports',
    label: 'Reports',
    mobile: 'Reports',
    icon: ChartNoAxesCombined,
  },
  { to: '/finances', label: 'Finances', mobile: 'Finances', icon: Landmark },
  { to: '/settings', label: 'Settings', mobile: 'Settings', icon: Settings },
] satisfies {
  to: string
  label: Message
  mobile: Message
  icon: typeof Wallet
}[]

export function AppShell() {
  const { t } = useLocale()
  const { pathname } = useLocation()
  const showQuickEntry = pathname !== '/' && pathname !== '/transactions'
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[230px_minmax(0,1fr)] lg:grid-cols-[252px_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3"
      >
        {t('Skip to content')}
      </a>
      <aside className="contents md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-r md:border-border md:bg-card md:p-5">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:static md:border-0 md:px-1 md:pb-8">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 text-base font-bold tracking-tight"
          >
            <span className="shrink-0 rounded-xl bg-primary p-2.5 text-primary-foreground shadow-sm">
              <Wallet size={20} aria-hidden="true" />
            </span>
            {t('Personal Finance')}
          </Link>
          {showQuickEntry && (
            <Link
              to="/transactions?new=1"
              aria-label={t('Record a transaction')}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground md:hidden"
            >
              <Plus size={23} aria-hidden="true" />
            </Link>
          )}
        </header>
        <nav
          aria-label={t('Main navigation')}
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-1 border-t border-border bg-card px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:flex md:flex-col md:gap-1.5 md:border-0 md:p-0"
        >
          {navigation.map(({ to, label, mobile, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              aria-label={
                mobile === label ? t(label) : `${t(label)} (${t(mobile)})`
              }
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted md:min-h-12 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm',
                  isActive && 'bg-primary/10 font-bold text-primary',
                )
              }
            >
              <Icon size={21} className="shrink-0" aria-hidden="true" />
              <span className="max-w-full break-words text-center leading-tight md:hidden">
                {t(mobile)}
              </span>
              <span className="hidden max-w-full break-words text-left leading-tight md:inline">
                {t(label)}
              </span>
            </NavLink>
          ))}
        </nav>
        {showQuickEntry && (
          <Link
            to="/transactions?new=1"
            className="mt-7 hidden min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-center text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 md:flex"
          >
            <Plus size={18} aria-hidden="true" /> {t('Record a transaction')}
          </Link>
        )}
      </aside>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:px-7 md:py-8 lg:px-10 lg:py-10"
      >
        <Outlet />
      </main>
    </div>
  )
}
