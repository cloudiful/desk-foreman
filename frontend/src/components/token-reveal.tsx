import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Alert, CopyButton } from '@cloudiful/ui/feedback'
import { Button } from '@cloudiful/ui/controls'

interface TokenRevealProps {
  token: string
  onDismiss: () => void
}

export function TokenReveal({ token, onDismiss }: TokenRevealProps) {
  const { t } = useTranslation()
  const labels = {
    idle: t('shared.token.copyAriaLabel'),
    copied: t('shared.token.copied'),
    failed: t('shared.notifications.copyFailed'),
  }
  async function copyToken(): Promise<void> {
    try {
      await navigator.clipboard.writeText(token)
      toast.success(labels.copied)
    } catch (error) {
      toast.error(labels.failed)
      throw error
    }
  }
  return (
    <Alert title={t('shared.token.copyTitle')}>
      <p>{t('shared.token.copyDescription')}</p>
      <code className="block overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-xs break-all">
        {token}
      </code>
      <div className="flex flex-wrap gap-2">
        <CopyButton key={token} labels={labels} onCopy={copyToken} />
        <Button type="button" variant="outline" onClick={onDismiss}>
          <X className="size-4" aria-hidden="true" />
          {t('shared.confirm.cancel')}
        </Button>
      </div>
    </Alert>
  )
}
