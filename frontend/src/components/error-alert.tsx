import { useTranslation } from 'react-i18next'
import { ErrorState } from '@cloudiful/ui/feedback'
import { Button } from '@cloudiful/ui/controls'

interface ErrorAlertProps {
  error: string
  onRetry?: () => void
}

export function ErrorAlert({ error, onRetry }: ErrorAlertProps) {
  const { t } = useTranslation()
  return (
    <ErrorState
      density="compact"
      title={error}
      action={
        onRetry && (
          <Button variant="outline" onClick={onRetry}>
            {t('shared.errorAlert.retry')}
          </Button>
        )
      }
    >
      {t('shared.errorAlert.description')}
    </ErrorState>
  )
}
