import { Download } from 'lucide-react'
import { useInstall } from '@/app/install-context'
import { useLocale } from '@/app/locale-context'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/form-controls'

export function InstallPanel() {
  const { t } = useLocale()
  const { installed, canInstall, installing, install } = useInstall()

  return (
    <Card className="mt-5 space-y-3">
      <h2 className="font-semibold">{t('Install app')}</h2>
      <p className="text-sm text-muted-foreground">
        {t(
          'Open Personal Finance from your home screen or desktop. An internet connection is required.',
        )}
      </p>
      {installed ? (
        <p role="status" className="text-sm font-medium">
          {t('The app is installed.')}
        </p>
      ) : canInstall || installing ? (
        <Button disabled={installing} onClick={() => void install()}>
          <Download size={18} aria-hidden="true" />
          {t(installing ? 'Installing…' : 'Install app')}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t(
            'Use your browser menu to install the app, or on iPhone and iPad open Safari, tap Share, then Add to Home Screen.',
          )}
        </p>
      )}
    </Card>
  )
}
