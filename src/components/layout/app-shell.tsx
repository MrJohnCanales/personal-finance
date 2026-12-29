import { useLocale } from '@/app/locale-context'
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  Settings,
  Wallet,
  Landmark,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUpFromLine,
  PiggyBank,
  X,
  Eye,
  EyeOff,
} from 'lucide-react'
import { Fragment, useId, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { cn } from '@/lib/utils'
import type { Message } from '@/lib/i18n'
import { Modal } from '@/components/ui/modal'
import { usePrivacy } from '@/app/privacy-context'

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

const quickActions = [
  {
    to: '/transactions?new=1&kind=expense',
    label: 'Record expense',
    icon: ArrowUpRight,
  },
  {
    to: '/transactions?new=1&kind=income',
    label: 'Record income',
    icon: ArrowDownLeft,
  },
  {
    to: '/finances/accounts?operation=transfer#transfers',
    label: 'Transfer money',
    icon: ArrowLeftRight,
  },
  {
    to: '/finances/savings?operation=contribution',
    label: 'Save money',
    icon: PiggyBank,
  },
  {
    to: '/finances/savings?operation=withdrawal',
    label: 'Withdraw savings',
    icon: ArrowUpFromLine,
  },
  {
    to: '/finances/savings?operation=expense',
    label: 'Pay from savings',
    icon: Wallet,
  },
] as const

function quickActionDestination(to: string, pathname: string, search: string) {
  if (pathname !== '/transactions' || !to.startsWith('/transactions?'))
    return to
  const params = new URLSearchParams(search)
  new URLSearchParams(to.split('?')[1]).forEach((value, key) =>
    params.set(key, value),
  )
  return `/transactions?${params}`
}

function QuickActions() {
  const { t } = useLocale()
  const location = useLocation()
  const titleId = useId()
  const [open, setOpen] = useState(false)
  return (
    <div className="relative flex min-w-0 items-center justify-center md:order-last md:mt-3 md:w-full">
      <button
        type="button"
        aria-label={t('Quick actions')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="group flex min-h-[3.65rem] w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-primary md:min-h-12 md:flex-row md:gap-2 md:bg-primary md:px-3 md:text-primary-foreground"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-md transition-transform motion-reduce:transition-none group-active:scale-95 md:size-7 md:rounded-none md:shadow-none">
          <Plus size={25} strokeWidth={2.5} aria-hidden="true" />
        </span>
        <span className="text-[11px] font-semibold leading-tight md:text-sm">
          {t('Add')}
        </span>
      </button>
      {open && (
        <Modal
          aria-labelledby={titleId}
          onDismiss={() => setOpen(false)}
          dismissOnBackdrop
          className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl shadow-2xl md:inset-0 md:m-auto md:h-fit md:max-w-md md:rounded-2xl"
        >
          <div className="space-y-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3 px-1 py-1">
              <h2 id={titleId} className="text-lg font-semibold">
                {t('Quick actions')}
              </h2>
              <button
                type="button"
                aria-label={t('Close quick actions')}
                onClick={() => setOpen(false)}
                className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-muted"
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>
            {quickActions.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={quickActionDestination(
                  to,
                  location.pathname,
                  location.search,
                )}
                state={
                  location.pathname === '/finances/savings' &&
                  to.startsWith('/finances/savings')
                    ? { savingsShortcut: `${location.key}:${to}` }
                    : location.pathname === '/finances/accounts' &&
                        to.startsWith('/finances/accounts?operation=transfer')
                      ? { transferShortcut: `${location.key}:${to}` }
                      : undefined
                }
                onClick={() => setOpen(false)}
                className="flex min-h-14 items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm font-semibold hover:bg-muted active:bg-muted"
              >
                <span
                  className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary',
                    label === 'Record expense' &&
                      'bg-destructive/10 text-destructive',
                  )}
                >
                  <Icon size={21} aria-hidden="true" />
                </span>
                {t(label)}
              </Link>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

export function AppShell() {
  const { t } = useLocale()
  const { hidden, toggle } = usePrivacy()
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[230px_minmax(0,1fr)] lg:grid-cols-[252px_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3"
      >
        {t('Skip to content')}
      </a>
      <aside className="contents md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-r md:border-border md:bg-card md:p-5">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-card px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-16 md:static md:border-0 md:px-1 md:pb-8">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 text-base font-bold tracking-tight"
          >
            <span className="shrink-0 rounded-xl bg-primary p-2.5 text-primary-foreground shadow-sm">
              <Wallet size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0 break-words leading-tight">
              {t('Personal Finance')}
            </span>
          </Link>
          <button
            type="button"
            aria-label={t(
              hidden ? 'Show financial amounts' : 'Hide financial amounts',
            )}
            aria-pressed={hidden}
            title={t(
              hidden ? 'Show financial amounts' : 'Hide financial amounts',
            )}
            onClick={toggle}
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-xl border border-border transition-colors hover:bg-muted',
              hidden && 'bg-primary/10 text-primary',
            )}
          >
            {hidden ? (
              <EyeOff size={20} aria-hidden="true" />
            ) : (
              <Eye size={20} aria-hidden="true" />
            )}
          </button>
        </header>
        <nav
          aria-label={t('Main navigation')}
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-1 border-t border-border bg-card px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:flex md:flex-col md:gap-1.5 md:border-0 md:p-0"
        >
          {navigation.map(({ to, label, mobile, icon: Icon }) => (
            <Fragment key={to}>
              {to === '/reports' && <QuickActions />}
              <NavLink
                to={to}
                end={to === '/'}
                aria-label={
                  mobile === label ? t(label) : `${t(label)} (${t(mobile)})`
                }
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted md:min-h-12 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm',
                    to === '/settings' &&
                      'max-md:fixed max-md:top-[max(0.625rem,env(safe-area-inset-top))] max-md:right-4 max-md:size-11 max-md:min-h-11 max-md:border max-md:border-border max-md:bg-card',
                    isActive && 'bg-primary/10 font-bold text-primary',
                  )
                }
              >
                <Icon size={21} className="shrink-0" aria-hidden="true" />
                <span
                  className={cn(
                    'max-w-full break-words text-center leading-tight md:hidden',
                    to === '/settings' && 'sr-only',
                  )}
                >
                  {t(mobile)}
                </span>
                <span className="hidden max-w-full break-words text-left leading-tight md:inline">
                  {t(label)}
                </span>
              </NavLink>
            </Fragment>
          ))}
        </nav>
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
