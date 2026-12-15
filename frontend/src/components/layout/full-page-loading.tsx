import { LoadingState } from '@cloudiful/ui/feedback'
import { useTranslation } from 'react-i18next'

export function FullPageLoading({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-screen items-center justify-center">
      <LoadingState>{label ?? t('shared.dataTable.loading')}</LoadingState>
    </div>
  )
}
