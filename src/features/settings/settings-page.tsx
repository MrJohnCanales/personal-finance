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
import { usePrivacy } from '@/app/privacy-context'
import { Button } from '@/components/ui/form-controls'

const options = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] satisfies { value: Theme; label: Message; icon: typeof Sun }[]

export function SettingsPage() {
  const { t } = useLocale()
  const { theme, setTheme } = useTheme()
  const { hidden, toggle } = usePrivacy()
  return (
    <>
      <PageHeading title={t('Settings')} />
      <Card className="grid items-start gap-5 lg:grid-cols-2">
        <fieldset>
          <legend className="font-semibold">{t('Appearance')}</legend>
          <div className="mt-3 grid grid-cols-3 gap-2">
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
        <div className="space-y-3 border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
          <h2 className="font-semibold">{t('Language')}</h2>
          <LanguageSelect hideLabel />
        </div>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">{t('Balance privacy mode')}</h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'Conceal displayed financial amounts, percentages and charts. Amounts in active editing fields remain visible.',
          )}
        </p>
        <Button aria-pressed={hidden} onClick={toggle}>
          {t(hidden ? 'Show financial amounts' : 'Hide financial amounts')}
        </Button>
      </Card>
      <CurrencyPreferences />
      <InstallPanel />
      <AccountPanel />
    </>
  )
}
