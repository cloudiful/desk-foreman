import { FilterBar } from '@cloudiful/ui/filter'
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DataTableColumn } from '@/components/data-table'
import { Archive, ArchiveRestore, GitBranch, RefreshCw } from 'lucide-react'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  archiveWorkspaceBindingMutation,
  listWorkspaceBindingsOptions,
  listWorkspaceBindingsQueryKey,
  restoreWorkspaceBindingMutation,
  type ListWorkspaceBindingsData,
  type WorkspaceBindingResponse,
} from '@/api/generated'
import { errorMessage } from '@/api/http'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { ErrorAlert } from '@/components/error-alert'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { TablePagination } from '@/components/table-pagination'
import { Button, Input } from '@cloudiful/ui/controls'
import { ListLayout } from '@cloudiful/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { formatDateTime } from '@/utils/format'
import { pageCount, pageOffset } from '@/utils/pagination'
import { WorkspaceGitUpstreamsDialog } from './workspace-git-upstreams-dialog'

type LifecycleFilter = 'all' | 'active' | 'archived'
type BindingAction = 'archive' | 'restore'

const BINDING_PAGE_SIZE = 20
const FILTER_DEBOUNCE_MS = 250

function truncateId(id: string | null | undefined): string {
  if (!id) return ''
  return id.length > 12 ? `${id.slice(0, 12)}…` : id
}

function parseApplicationId(value: string): number | undefined {
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

const BindingActions = createContext<
  (row: WorkspaceBindingResponse) => ReactNode
>(() => null)

function BindingActionsCell({
  row,
}: {
  row: { original: WorkspaceBindingResponse }
}) {
  return useContext(BindingActions)(row.original)
}

export function WorkspaceBindingsPage() {
  const { t } = useTranslation()
  const menuTriggers = useRef(new Map<number, HTMLButtonElement>())
  const dialogReturnTarget = useRef<HTMLButtonElement | null>(null)

  function restoreMenuFocus(event: Event) {
    const target = dialogReturnTarget.current
    dialogReturnTarget.current = null
    if (target?.isConnected) {
      event.preventDefault()
      target.focus()
    }
  }
  const [advancedExpanded, setAdvancedExpanded] = useState(false)
  const queryClient = useQueryClient()
  const [applicationId, setApplicationId] = useState('')
  const [externalUserId, setExternalUserId] = useState('')
  const [workspaceKey, setWorkspaceKey] = useState('')
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>('all')
  const [page, setPage] = useState(1)
  const [upstreamsBinding, setUpstreamsBinding] =
    useState<WorkspaceBindingResponse | null>(null)
  const [actionTarget, setActionTarget] = useState<{
    binding: WorkspaceBindingResponse
    action: BindingAction
  } | null>(null)

  const debouncedExternalUserId = useDebouncedValue(
    externalUserId,
    FILTER_DEBOUNCE_MS,
  )
  const debouncedWorkspaceKey = useDebouncedValue(
    workspaceKey,
    FILTER_DEBOUNCE_MS,
  )

  useEffect(() => {
    setPage(1)
  }, [
    applicationId,
    debouncedExternalUserId,
    debouncedWorkspaceKey,
    lifecycleFilter,
  ])

  const query: NonNullable<ListWorkspaceBindingsData['query']> = {
    limit: BINDING_PAGE_SIZE,
    offset: pageOffset(page, BINDING_PAGE_SIZE),
    application_id: parseApplicationId(applicationId),
    external_user_id: debouncedExternalUserId.trim() || undefined,
    workspace_key: debouncedWorkspaceKey.trim() || undefined,
    lifecycle_state: lifecycleFilter === 'all' ? undefined : lifecycleFilter,
  }

  const bindingsQuery = useQuery({
    ...listWorkspaceBindingsOptions({ query }),
    placeholderData: (previous) => previous,
  })

  const archiveBinding = useMutation({
    ...archiveWorkspaceBindingMutation(),
  })
  const restoreBinding = useMutation({
    ...restoreWorkspaceBindingMutation(),
  })

  const total = bindingsQuery.data?.total ?? 0
  const rows = bindingsQuery.data?.items ?? []
  const totalPages = pageCount(total, BINDING_PAGE_SIZE)

  useEffect(() => {
    if (bindingsQuery.isSuccess && page > totalPages) setPage(totalPages)
  }, [bindingsQuery.isSuccess, page, totalPages])

  function actionLabel(action: BindingAction): string {
    return action === 'archive'
      ? t('workspaceBindings.actions.archive')
      : t('workspaceBindings.actions.restore')
  }

  async function confirmAction(): Promise<void> {
    if (!actionTarget) return
    const mutation =
      actionTarget.action === 'archive' ? archiveBinding : restoreBinding
    try {
      await mutation.mutateAsync({
        path: { binding_id: actionTarget.binding.workspace_binding_id },
      })
      toast.success(
        actionTarget.action === 'archive'
          ? t('workspaceBindings.notifications.archiveSuccess')
          : t('workspaceBindings.notifications.restoreSuccess'),
        {
          description: t('workspaceBindings.notifications.binding', {
            id: actionTarget.binding.workspace_binding_id,
          }),
        },
      )
      setActionTarget(null)
      await queryClient.invalidateQueries({
        queryKey: listWorkspaceBindingsQueryKey(),
      })
    } catch (error) {
      toast.error(
        actionTarget.action === 'archive'
          ? t('workspaceBindings.errors.archive')
          : t('workspaceBindings.errors.restore'),
        {
          description: errorMessage(
            error,
            actionTarget.action === 'archive'
              ? t('workspaceBindings.errors.archive')
              : t('workspaceBindings.errors.restore'),
          ),
        },
      )
    }
  }

  function commands(row: WorkspaceBindingResponse, context = false) {
    const Item = context ? ContextMenuItem : DropdownMenuItem
    return (
      <>
        <Item
          onSelect={() => {
            dialogReturnTarget.current =
              menuTriggers.current.get(row.workspace_binding_id) ?? null
            setUpstreamsBinding(row)
          }}
        >
          <GitBranch aria-hidden="true" />
          {t('workspaceBindings.upstreams.actions.open')}
        </Item>
        {row.lifecycle_state === 'active' ? (
          <Item
            disabled={archiveBinding.isPending || restoreBinding.isPending}
            onSelect={() => {
              dialogReturnTarget.current =
                menuTriggers.current.get(row.workspace_binding_id) ?? null
              setActionTarget({ binding: row, action: 'archive' })
            }}
          >
            <Archive aria-hidden="true" />
            {t('workspaceBindings.actions.archive')}
          </Item>
        ) : (
          <Item
            disabled={archiveBinding.isPending || restoreBinding.isPending}
            onSelect={() => {
              dialogReturnTarget.current =
                menuTriggers.current.get(row.workspace_binding_id) ?? null
              setActionTarget({ binding: row, action: 'restore' })
            }}
          >
            <ArchiveRestore aria-hidden="true" />
            {t('workspaceBindings.actions.restore')}
          </Item>
        )}
      </>
    )
  }

  function dropdown(row: WorkspaceBindingResponse) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <MenuTriggerButton
            ref={(element) => {
              if (element)
                menuTriggers.current.set(row.workspace_binding_id, element)
              else menuTriggers.current.delete(row.workspace_binding_id)
            }}
            data-theme="dark"
            aria-label={`${t('shared.actions.more')}: #${row.workspace_binding_id}`}
            onClick={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.stopPropagation()}
          />
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent
            data-theme="dark"
            align="end"
            onClick={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.stopPropagation()}
          >
            {commands(row)}
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenu>
    )
  }

  const columns: DataTableColumn<WorkspaceBindingResponse>[] = [
    {
      accessorKey: 'workspace_binding_id',
      header: t('workspaceBindings.table.binding'),
      cell: ({ row }) => (
        <span className="font-mono text-sm">
          #{row.original.workspace_binding_id}
        </span>
      ),
    },
    {
      id: 'identity',
      header: t('workspaceBindings.table.identity'),
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className="text-sm">
            {t('workspaceBindings.identity.application')} #
            {row.original.application_id}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {row.original.external_user_id}
            {row.original.resource_kind ? (
              <span>
                {' · '}
                {row.original.resource_kind}:
                {truncateId(row.original.resource_id)}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      id: 'workspace',
      header: t('workspaceBindings.table.workspace'),
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className="truncate font-mono text-xs text-muted-foreground">
            {row.original.workspace_root}
          </div>
          <div className="text-xs text-muted-foreground">
            {row.original.workspace_key}
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'lifecycle_state',
      header: t('workspaceBindings.table.state'),
      cell: ({ row }) => <StatusBadge status={row.original.lifecycle_state} />,
    },
    {
      accessorKey: 'last_used_at',
      header: t('workspaceBindings.table.lastUsed'),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {formatDateTime(row.original.last_used_at)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: BindingActionsCell,
    },
  ]

  const pending = archiveBinding.isPending || restoreBinding.isPending

  return (
    <>
      <PageHeader
        actions={
          <Button
            variant="outline"
            className="w-9 p-0"
            disabled={bindingsQuery.isFetching}
            aria-label={t('workspaceBindings.actions.refresh')}
            onClick={() => void bindingsQuery.refetch()}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
          </Button>
        }
      />

      <ListLayout
        toolbar={
          <FilterBar
            label={t('workspaceBindings.filters.label')}
            actions={
              <Button
                variant="ghost"
                onClick={() => {
                  setApplicationId('')
                  setExternalUserId('')
                  setWorkspaceKey('')
                  setLifecycleFilter('all')
                  setPage(1)
                }}
              >
                {t('workspaceBindings.filters.reset')}
              </Button>
            }
            advanced={{
              label: t('workspaceBindings.filters.advanced'),
              expanded: advancedExpanded,
              onExpandedChange: setAdvancedExpanded,
              appliedCount:
                Number(Boolean(debouncedExternalUserId.trim())) +
                Number(Boolean(debouncedWorkspaceKey.trim())),
              appliedCountLabel: (count) =>
                t('workspaceBindings.filters.appliedCount', { count }),
              content: (
                <div className="flex flex-wrap gap-3">
                  <Input
                    value={externalUserId}
                    onChange={(event) => setExternalUserId(event.target.value)}
                    placeholder={t('workspaceBindings.filters.externalUserId')}
                    aria-label={t('workspaceBindings.filters.externalUserId')}
                    className="w-full md:max-w-xs"
                  />
                  <Input
                    value={workspaceKey}
                    onChange={(event) => setWorkspaceKey(event.target.value)}
                    placeholder={t('workspaceBindings.filters.workspaceKey')}
                    aria-label={t('workspaceBindings.filters.workspaceKey')}
                    className="w-full md:max-w-xs"
                  />
                </div>
              ),
            }}
          >
            <Input
              value={applicationId}
              onChange={(event) => setApplicationId(event.target.value)}
              placeholder={t('workspaceBindings.filters.applicationId')}
              aria-label={t('workspaceBindings.filters.applicationId')}
              type="number"
              className="w-32 sm:w-40"
            />
            <Select
              value={lifecycleFilter}
              onValueChange={(value) =>
                setLifecycleFilter(value as LifecycleFilter)
              }
            >
              <SelectTrigger
                className="w-36"
                aria-label={t('workspaceBindings.filters.allStates')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('workspaceBindings.filters.allStates')}
                </SelectItem>
                <SelectItem value="active">
                  {t('workspaceBindings.filters.active')}
                </SelectItem>
                <SelectItem value="archived">
                  {t('workspaceBindings.filters.archived')}
                </SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="secondary"
              disabled={bindingsQuery.isFetching}
              onClick={() => {
                setPage(1)
                void bindingsQuery.refetch()
              }}
            >
              {t('workspaceBindings.actions.apply')}
            </Button>
          </FilterBar>
        }
        pagination={
          <TablePagination
            page={page}
            pageSize={BINDING_PAGE_SIZE}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        }
      >
        {bindingsQuery.error ? (
          <div className="p-4">
            <ErrorAlert
              error={errorMessage(
                bindingsQuery.error,
                t('workspaceBindings.errors.load'),
              )}
              onRetry={() => void bindingsQuery.refetch()}
            />
          </div>
        ) : (
          <BindingActions value={dropdown}>
            <DataTable
              fill
              page={page}
              pageSize={BINDING_PAGE_SIZE}
              wrapRow={(row, element) => (
                <ContextMenu>
                  <RowContextMenuTrigger>{element}</RowContextMenuTrigger>
                  <ContextMenuPortal>
                    <ContextMenuContent
                      data-theme="dark"
                      onClick={(event) => event.stopPropagation()}
                      onContextMenu={(event) => event.stopPropagation()}
                    >
                      {commands(row, true)}
                    </ContextMenuContent>
                  </ContextMenuPortal>
                </ContextMenu>
              )}
              columns={columns}
              data={rows}
              getRowId={(row) => String(row.workspace_binding_id)}
              loading={bindingsQuery.isPending}
              emptyTitle={t('workspaceBindings.empty.title')}
              emptyDescription={t('workspaceBindings.empty.description')}
              caption={t('workspaceBindings.table.binding')}
            />
          </BindingActions>
        )}
      </ListLayout>

      {upstreamsBinding ? (
        <WorkspaceGitUpstreamsDialog
          onCloseAutoFocus={restoreMenuFocus}
          key={upstreamsBinding.workspace_binding_id}
          binding={upstreamsBinding}
          onOpenChange={(open) => {
            if (!open) setUpstreamsBinding(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        onCloseAutoFocus={restoreMenuFocus}
        open={actionTarget !== null}
        title={
          actionTarget
            ? t('workspaceBindings.confirmations.title', {
                action: actionLabel(actionTarget.action),
              })
            : ''
        }
        description={
          actionTarget
            ? t(
                actionTarget.action === 'archive'
                  ? 'workspaceBindings.confirmations.archiveDescription'
                  : 'workspaceBindings.confirmations.restoreDescription',
                {
                  id: `#${actionTarget.binding.workspace_binding_id}`,
                },
              )
            : undefined
        }
        confirmLabel={
          actionTarget
            ? actionLabel(actionTarget.action)
            : t('shared.confirm.confirm')
        }
        cancelLabel={t('shared.confirm.cancel')}
        destructive={actionTarget?.action === 'archive'}
        pending={pending}
        onConfirm={() => void confirmAction()}
        onOpenChange={(open) => {
          if (!open && !pending) setActionTarget(null)
        }}
      />
    </>
  )
}
