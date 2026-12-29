import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Outlet } from 'react-router'
import { useLocale } from '@/app/locale-context'
import { AccountPanel } from '@/features/auth/account-panel'
import { useAuth } from '@/features/auth/auth-context'
import { PageHeading } from '@/components/layout/page-heading'
import { ErrorNotice } from '@/components/ui/form-controls'
import { LanguageSelect } from '@/components/ui/language-select'
import { transactionKey } from '@/features/transactions/transaction-data'
import { AccountForm } from './account-form'
import { financeKey, listAccounts, saveAccount } from './finance-data'
import type { AccountValues } from './finance-domain'
import { LoadingRecords } from './finance-ui'

function AccountSetup({ owner }: { owner: string }) {
  const { t } = useLocale()
  const queryClient = useQueryClient()
  const accounts = useQuery({
    queryKey: financeKey(owner, 'accounts'),
    queryFn: ({ signal }) => listAccounts(owner, signal),
  })
  const create = useMutation({
    mutationFn: (values: AccountValues) => saveAccount(owner, values),
    onSuccess: () => {
      try {
        const key = `personal-finance-onboarding:${owner}`
        if (localStorage.getItem(key) === null)
          localStorage.setItem(
            key,
            JSON.stringify({ open: true, completed: [] }),
          )
      } catch {
        /* The guide remains available from the dashboard. */
      }
      return queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
    },
  })

  if (accounts.data?.length) return <Outlet />

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-4 py-8 sm:px-6">
      <div className="flex justify-end">
        <LanguageSelect />
      </div>
      {accounts.isPending ? (
        <LoadingRecords />
      ) : accounts.isError ? (
        <ErrorNotice
          message={accounts.error.message}
          retry={() => void accounts.refetch()}
        />
      ) : (
        <>
          <PageHeading
            title={t('Set up your first financial account')}
            description={t(
              'Create an account to start recording income, expenses and savings.',
            )}
          />
          <p className="text-sm text-muted-foreground">
            {t(
              'Use the balance before any transactions you plan to record or assign to this account.',
            )}
          </p>
          <AccountForm
            onSave={create.mutate}
            pending={create.isPending}
            error={create.error?.message}
          />
        </>
      )}
      <AccountPanel />
    </main>
  )
}

export function AccountRequired() {
  const { session } = useAuth()
  return session ? (
    <AccountSetup key={session.user.id} owner={session.user.id} />
  ) : null
}
