import { NavLink, Outlet } from 'react-router'
import { useLocale } from '@/app/locale-context'
import { useAuth } from '@/features/auth/auth-context'
import { PageHeading } from '@/components/layout/page-heading'
import { cn } from '@/lib/utils'
import type { Message } from '@/lib/i18n'

const sections = [
  { to: 'accounts', label: 'Accounts' },
  { to: 'budgets', label: 'Budgets' },
  { to: 'recurring', label: 'Recurring transactions' },
  { to: 'goals', label: 'Savings goals' },
] satisfies { to: string; label: Message }[]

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
        className="flex flex-wrap gap-2 border-b border-border pb-4"
      >
        {sections.map((section) => (
          <NavLink
            key={section.to}
            to={section.to}
            className={({ isActive }) =>
              cn(
                'min-h-11 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:bg-muted',
                isActive
                  ? 'bg-primary text-primary-foreground hover:bg-primary'
                  : 'bg-card',
              )
            }
          >
            {t(section.label)}
          </NavLink>
        ))}
      </nav>
      <Outlet context={session.user.id} />
    </div>
  )
}
