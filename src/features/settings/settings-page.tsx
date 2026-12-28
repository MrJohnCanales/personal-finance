import { useLocale } from '@/app/locale-context'
import { AccountPanel } from '@/features/auth/account-panel'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type Theme } from '@/app/theme-context'
import { Card } from '@/components/ui/card'
import { PageHeading } from '@/components/layout/page-heading'
import { LanguageSelect } from '@/components/ui/language-select'
import type { Message } from '@/lib/i18n'
import { CurrencyPreferences } from './currency-preferences'
import { InstallPanel } from './install-panel'

const options = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] satisfies { value: Theme; label: Message; icon: typeof Sun }[]

export function SettingsPage() {
  const { t } = useLocale()
  const { theme, setTheme } = useTheme()
  return (
    <>
      <PageHeading
        title={t('Settings')}
        description={t('Manage your personal preferences.')}
      />
      <Card>
        <fieldset>
          <legend className="font-semibold">{t('Appearance')}</legend>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">
            {t('Choose how the application looks on this device.')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {options.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className="relative flex min-h-20 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium has-checked:border-primary has-checked:bg-muted has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="theme"
                  value={value}
                  checked={theme === value}
                  onChange={() => setTheme(value)}
                />
                <Icon size={22} aria-hidden="true" />
                {t(label)}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>
      <Card className="mt-5 space-y-3">
        <h2 className="font-semibold">{t('Language')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('Choose your preferred language for this device.')}
        </p>
        <LanguageSelect />
      </Card>
      <CurrencyPreferences />
      <InstallPanel />
      <AccountPanel />
    </>
  )
}
