import { NavLink, Outlet } from 'react-router'
import { useLocale } from '@/app/locale-context'
import { useAuth } from '@/features/auth/auth-context'
import { PageHeading } from '@/components/layout/page-heading'
import { cn } from '@/lib/utils'
import type { Message } from '@/lib/i18n'
import { Landmark, PieChart, Repeat, Target } from 'lucide-react'

const sections = [
  { to: 'accounts', label: 'Accounts', icon: Landmark },
  { to: 'budgets', label: 'Budgets', icon: PieChart },
  { to: 'recurring', label: 'Recurring transactions', icon: Repeat },
  { to: 'goals', label: 'Savings goals', icon: Target },
] satisfies { to: string; label: Message; icon: typeof Landmark }[]

export function FinancesLayout() {
  const { session } = useAuth(),
    { t } = useLocale()
  if (!session) return null
  return (
    <div className="space-y-5">
      <PageHeading
        title={t('Finances')}
        description={t('Manage accounts, spending plans and financial goals.')}
      />
      <nav
        aria-label={t('Finance sections')}
        className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm lg:grid-cols-4"
      >
        {sections.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex min-h-14 min-w-0 items-center gap-2 rounded-xl px-2.5 py-2.5 text-sm font-semibold transition-colors hover:bg-muted sm:px-3',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground',
              )
            }
          >
            <Icon size={20} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words leading-tight">
              {t(label)}
            </span>
          </NavLink>
        ))}
      </nav>
      <Outlet context={session.user.id} />
    </div>
  )
}
