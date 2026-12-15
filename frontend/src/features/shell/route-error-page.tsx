import { useTranslation } from 'react-i18next'
import { Alert } from '@cloudiful/ui/feedback'
import { Button } from '@cloudiful/ui/controls'

export function RouteErrorPage() {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4">
      <Alert
        density="compact"
        tone="danger"
        className="max-w-md"
        title={t('app.errorBoundary.title')}
      >
        <span>{t('app.errorBoundary.description')}</span>
        <Button
          variant="destructive"

          onClick={() => window.location.reload()}
        >
          {t('app.errorBoundary.reload')}
        </Button>
      </Alert>
    </div>
  )
}
