import { useTranslation } from 'react-i18next'
import { Badge } from '@cloudiful/ui/controls'

type StatusTone = 'success' | 'error' | 'warning' | 'neutral'

const STATUS_TONES: Record<string, StatusTone> = {
  online: 'success',
  active: 'success',
  success: 'success',
  running: 'success',
  ready: 'success',
  offline: 'error',
  inactive: 'error',
  failed: 'error',
  failure: 'error',
  error: 'error',
  cleanup_failed: 'error',
  timed_out: 'error',
  pending: 'warning',
  idle: 'warning',
  stale: 'warning',
  archived: 'warning',
  expired: 'warning',
  cancelled: 'neutral',
  exited: 'neutral',
  removed: 'neutral',
  disabled: 'neutral',
}

interface StatusBadgeProps {
  status: string | null | undefined
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { t } = useTranslation()
  const key = status ?? ''
  const tone = STATUS_TONES[key] ?? 'neutral'
  const label = key
    ? t(`shared.status.${key}`, { defaultValue: key })
    : t('shared.status.unknown')

  return (
    <Badge tone={tone === 'error' ? 'danger' : tone}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      <span className="whitespace-nowrap">{label}</span>
    </Badge>
  )
}
