import { useRef } from 'react'
import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/status-badge'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  MenuTriggerButton,
  RowContextMenuTrigger,
} from '@cloudiful/ui/menu'
import { useTheme } from '@/lib/theme-context'
import { formatDateTime } from '@/utils/format'

export interface TokenCardItem {
  token_id: number
  token_name: string
  created_at: string
  expires_at?: string | null
  is_active: boolean
  scopes: string[]
}

interface TokenCardsProps<T extends TokenCardItem> {
  tokens: T[]
  emptyLabel: string
  onRevoke: (token: T, trigger?: HTMLButtonElement | null) => void
}

function tokenStatus(token: TokenCardItem): string {
  if (!token.is_active) return 'disabled'
  if (token.expires_at) {
    const expires = new Date(token.expires_at).getTime()
    if (!Number.isNaN(expires) && expires <= Date.now()) return 'expired'
  }
  return 'active'
}

export function TokenCards<T extends TokenCardItem>({
  tokens,
  emptyLabel,
  onRevoke,
}: TokenCardsProps<T>) {
  const { t } = useTranslation()
  const { mode } = useTheme()
  const menuTriggers = useRef(new Map<number, HTMLButtonElement>())

  function commands(token: T, context = false) {
    const Item = context ? ContextMenuItem : DropdownMenuItem
    return (
      <Item
        data-variant="destructive"
        onSelect={() =>
          onRevoke(token, menuTriggers.current.get(token.token_id) ?? null)
        }
      >
        <Trash2 aria-hidden="true" />
        {t('shared.token.revoke')}
      </Item>
    )
  }

  if (!tokens.length) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>
  }

  return (
    <div className="space-y-2">
      {tokens.map((token) => (
        <ContextMenu key={token.token_id}>
          <RowContextMenuTrigger>
            <div className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {token.token_name}
                  </span>
                  <StatusBadge status={tokenStatus(token)} />
                </div>
                <div className="text-xs text-muted-foreground">
                  {t('shared.token.created', {
                    time: formatDateTime(token.created_at),
                  })}
                  {token.expires_at ? (
                    <>
                      {' · '}
                      {t('shared.token.expires', {
                        time: formatDateTime(token.expires_at),
                      })}
                    </>
                  ) : null}
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  {token.scopes.join(', ') || t('shared.token.noScopes')}
                </div>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <MenuTriggerButton
                    ref={(element) => {
                      if (element)
                        menuTriggers.current.set(token.token_id, element)
                      else menuTriggers.current.delete(token.token_id)
                    }}
                    data-theme={mode}
                    aria-label={`${t('shared.actions.more')}: ${token.token_name} #${token.token_id}`}
                    onClick={(event) => event.stopPropagation()}
                    onContextMenu={(event) => event.stopPropagation()}
                  />
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuContent
                    data-theme={mode}
                    align="end"
                    onClick={(event) => event.stopPropagation()}
                    onContextMenu={(event) => event.stopPropagation()}
                  >
                    {commands(token)}
                  </DropdownMenuContent>
                </DropdownMenuPortal>
              </DropdownMenu>
            </div>
          </RowContextMenuTrigger>
          <ContextMenuPortal>
            <ContextMenuContent
              data-theme={mode}
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.stopPropagation()}
            >
              {commands(token, true)}
            </ContextMenuContent>
          </ContextMenuPortal>
        </ContextMenu>
      ))}
    </div>
  )
}
