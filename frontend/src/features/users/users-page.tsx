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
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react'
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
  deleteUserMutation,
  listUsersOptions,
  listUsersQueryKey,
  updateUserMutation,
  type ListUsersData,
  type UserResponse,
} from '@/api/generated'
import { errorMessage } from '@/api/http'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { ErrorAlert } from '@/components/error-alert'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { TablePagination } from '@/components/table-pagination'
import { Badge, Button, Input } from '@cloudiful/ui/controls'
import { ListLayout } from '@cloudiful/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { formatDateTime, formatRelative, initials } from '@/utils/format'
import { PAGE_SIZE, pageCount, pageOffset } from '@/utils/pagination'
import { ResetPasswordDialog } from './reset-password-dialog'
import { UserFormDialog } from './user-form-dialog'
import { UserTokensDialog } from './user-tokens-dialog'

type RoleFilter = 'all' | 'admin' | 'user'
type StatusFilter = 'all' | 'active' | 'inactive'
type SortKey = 'login_name' | 'last_login_at' | 'updated_at'

const FILTER_DEBOUNCE_MS = 250

interface SortState {
  id: SortKey
  desc: boolean
}

const UserActions = createContext<(row: UserResponse) => ReactNode>(() => null)

function UserActionsCell({ row }: { row: { original: UserResponse } }) {
  return useContext(UserActions)(row.original)
}

export function UsersPage() {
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
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState>({ id: 'updated_at', desc: true })
  const [formTarget, setFormTarget] = useState<UserResponse | null | undefined>(
    undefined,
  )
  const [resetTarget, setResetTarget] = useState<UserResponse | null>(null)
  const [tokensTarget, setTokensTarget] = useState<UserResponse | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<UserResponse | null>(
    null,
  )

  const debouncedSearch = useDebouncedValue(search, FILTER_DEBOUNCE_MS)

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, roleFilter, statusFilter])

  const query: NonNullable<ListUsersData['query']> = {
    limit: PAGE_SIZE,
    offset: pageOffset(page, PAGE_SIZE),
    sort_by: sort.id,
    sort_dir: sort.desc ? 'desc' : 'asc',
    search: debouncedSearch.trim() || undefined,
    is_admin: roleFilter === 'all' ? undefined : roleFilter === 'admin',
    is_active: statusFilter === 'all' ? undefined : statusFilter === 'active',
  }

  const usersQuery = useQuery({
    ...listUsersOptions({ query }),
    placeholderData: (previous) => previous,
  })

  const activateUser = useMutation({ ...updateUserMutation() })
  const deactivateUser = useMutation({ ...deleteUserMutation() })

  const total = usersQuery.data?.total ?? 0
  const rows = usersQuery.data?.items ?? []
  const totalPages = pageCount(total, PAGE_SIZE)

  useEffect(() => {
    if (usersQuery.isSuccess && page > totalPages) setPage(totalPages)
  }, [usersQuery.isSuccess, page, totalPages])

  function changeSort(id: SortKey): void {
    setSort((current) =>
      current.id === id
        ? { id, desc: !current.desc }
        : { id, desc: id !== 'login_name' },
    )
    setPage(1)
  }

  function sortableHeader(label: string, id: SortKey) {
    const active = sort.id === id
    const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ArrowUpDown
    return (
      <Button
        variant="ghost"

        className="-ml-2 min-h-7 gap-1 px-2"
        aria-label={t('shared.sortBy', { column: label })}
        onClick={() => changeSort(id)}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </Button>
    )
  }

  async function activate(row: UserResponse): Promise<void> {
    try {
      await activateUser.mutateAsync({
        path: { user_id: row.user_id },
        body: {
          display_name: row.display_name,
          email: row.email,
          timezone: row.timezone,
          is_admin: row.is_admin,
          is_active: true,
        },
      })
      toast.success(t('users.notifications.userActivated'), {
        description: row.login_name,
      })
      await queryClient.invalidateQueries({ queryKey: listUsersQueryKey() })
    } catch (error) {
      toast.error(t('users.errors.activate'), {
        description: errorMessage(error, t('users.errors.activate')),
      })
    }
  }

  async function confirmDeactivate(): Promise<void> {
    if (!deactivateTarget) return
    try {
      await deactivateUser.mutateAsync({
        path: { user_id: deactivateTarget.user_id },
      })
      toast.success(t('users.notifications.userDeactivated'), {
        description: deactivateTarget.login_name,
      })
      setDeactivateTarget(null)
      await queryClient.invalidateQueries({ queryKey: listUsersQueryKey() })
    } catch (error) {
      toast.error(t('users.errors.deactivate'), {
        description: errorMessage(error, t('users.errors.deactivate')),
      })
    }
  }

  function commands(row: UserResponse, context = false) {
    const Item = context ? ContextMenuItem : DropdownMenuItem
    return (
      <>
        <Item
          onSelect={() => {
            dialogReturnTarget.current =
              menuTriggers.current.get(row.user_id) ?? null
            setFormTarget(row)
          }}
        >
          <Pencil aria-hidden="true" />
          {t('users.actions.edit')}
        </Item>
        <Item
          onSelect={() => {
            dialogReturnTarget.current =
              menuTriggers.current.get(row.user_id) ?? null
            setTokensTarget(row)
          }}
        >
          <KeyRound aria-hidden="true" />
          {t('users.actions.tokens')}
        </Item>
        <Item
          onSelect={() => {
            dialogReturnTarget.current =
              menuTriggers.current.get(row.user_id) ?? null
            setResetTarget(row)
          }}
        >
          <RefreshCw aria-hidden="true" />
          {t('users.actions.resetPassword')}
        </Item>
        {row.is_active ? (
          <Item
            data-variant="destructive"
            disabled={deactivateUser.isPending}
            onSelect={() => {
              dialogReturnTarget.current =
                menuTriggers.current.get(row.user_id) ?? null
              setDeactivateTarget(row)
            }}
          >
            {t('users.actions.deactivate')}
          </Item>
        ) : (
          <Item
            disabled={activateUser.isPending}
            onSelect={() => void activate(row)}
          >
            {t('users.actions.activate')}
          </Item>
        )}
      </>
    )
  }

  function dropdown(row: UserResponse) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <MenuTriggerButton
            ref={(element) => {
              if (element) menuTriggers.current.set(row.user_id, element)
              else menuTriggers.current.delete(row.user_id)
            }}
            data-theme="dark"
            aria-label={`${t('users.actions.more')}: ${row.login_name} #${row.user_id}`}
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

  const columns: DataTableColumn<UserResponse>[] = [
    {
      accessorKey: 'login_name',
      header: () => sortableHeader(t('users.table.user'), 'login_name'),
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
            {initials(row.original.display_name || row.original.login_name)}
          </div>
          <div className="min-w-0">
            <div className="truncate font-medium">
              {row.original.display_name}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              @{row.original.login_name}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'role',
      header: t('users.table.role'),
      cell: ({ row }) =>
        row.original.is_admin ? (
          <Badge>{t('users.roles.admin')}</Badge>
        ) : (
          <span className="text-sm text-muted-foreground">
            {t('users.roles.user')}
          </span>
        ),
    },
    {
      id: 'status',
      header: t('users.table.status'),
      cell: ({ row }) => (
        <StatusBadge status={row.original.is_active ? 'active' : 'inactive'} />
      ),
    },
    {
      accessorKey: 'last_login_at',
      header: () => sortableHeader(t('users.table.lastLogin'), 'last_login_at'),
      cell: ({ row }) => (
        <span
          className="whitespace-nowrap text-sm"
          title={formatDateTime(row.original.last_login_at)}
        >
          {formatRelative(row.original.last_login_at)}
        </span>
      ),
    },
    {
      accessorKey: 'updated_at',
      header: () => sortableHeader(t('users.table.updated'), 'updated_at'),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {formatRelative(row.original.updated_at)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: UserActionsCell,
    },
  ]

  return (
    <>
      <PageHeader
        actions={
          <>
            <Button
              variant="outline"
              className="w-9 p-0"
              disabled={usersQuery.isFetching}
              aria-label={t('users.actions.refresh')}
              onClick={() => void usersQuery.refetch()}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
            </Button>
            <Button
              aria-label={t('users.actions.create')}
              onClick={() => {
                dialogReturnTarget.current = null
                setFormTarget(null)
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {t('users.actions.create')}
              </span>
            </Button>
          </>
        }
      />

      <ListLayout
        toolbar={
          <FilterBar
            label={t('users.filters.label')}
            actions={
              <>
                <span className="text-sm text-muted-foreground">
                  {t('users.count', { shown: rows.length, total })}
                </span>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSearch('')
                    setRoleFilter('all')
                    setStatusFilter('all')
                    setPage(1)
                  }}
                >
                  {t('users.filters.reset')}
                </Button>
              </>
            }
            advanced={{
              label: t('users.filters.advanced'),
              expanded: advancedExpanded,
              onExpandedChange: setAdvancedExpanded,
              appliedCount:
                Number(roleFilter !== 'all') + Number(statusFilter !== 'all'),
              appliedCountLabel: (count) =>
                t('users.filters.appliedCount', { count }),
              content: (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={roleFilter}
                    onValueChange={(value) =>
                      setRoleFilter(value as RoleFilter)
                    }
                  >
                    <SelectTrigger
                      className="w-36"
                      aria-label={t('users.filters.allRoles')}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {t('users.filters.allRoles')}
                      </SelectItem>
                      <SelectItem value="admin">
                        {t('users.filters.admins')}
                      </SelectItem>
                      <SelectItem value="user">
                        {t('users.filters.users')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={statusFilter}
                    onValueChange={(value) =>
                      setStatusFilter(value as StatusFilter)
                    }
                  >
                    <SelectTrigger
                      className="w-36"
                      aria-label={t('users.filters.allStatuses')}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {t('users.filters.allStatuses')}
                      </SelectItem>
                      <SelectItem value="active">
                        {t('users.filters.active')}
                      </SelectItem>
                      <SelectItem value="inactive">
                        {t('users.filters.inactive')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ),
            }}
          >
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('users.searchPlaceholder')}
              aria-label={t('users.searchPlaceholder')}
              className="w-full md:max-w-xs"
            />
          </FilterBar>
        }
        pagination={
          <TablePagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        }
      >
        {usersQuery.error ? (
          <div className="p-4">
            <ErrorAlert
              error={errorMessage(usersQuery.error, t('users.errors.load'))}
              onRetry={() => void usersQuery.refetch()}
            />
          </div>
        ) : (
          <UserActions value={dropdown}>
            <DataTable
              fill
              page={page}
              pageSize={PAGE_SIZE}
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
              getRowId={(row) => String(row.user_id)}
              loading={usersQuery.isPending}
              emptyTitle={
                search ? t('users.empty.matchingTitle') : t('users.empty.title')
              }
              emptyDescription={
                search
                  ? t('users.empty.searchDescription')
                  : t('users.empty.description')
              }
              caption={t('users.table.user')}
            />
          </UserActions>
        )}
      </ListLayout>

      {formTarget !== undefined ? (
        <UserFormDialog
          onCloseAutoFocus={restoreMenuFocus}
          key={formTarget?.user_id ?? 'new'}
          user={formTarget}
          onOpenChange={(open) => {
            if (!open) setFormTarget(undefined)
          }}
        />
      ) : null}

      {resetTarget ? (
        <ResetPasswordDialog
          onCloseAutoFocus={restoreMenuFocus}
          key={resetTarget.user_id}
          user={resetTarget}
          onOpenChange={(open) => {
            if (!open) setResetTarget(null)
          }}
        />
      ) : null}

      {tokensTarget ? (
        <UserTokensDialog
          onCloseAutoFocus={restoreMenuFocus}
          key={tokensTarget.user_id}
          user={tokensTarget}
          onOpenChange={(open) => {
            if (!open) setTokensTarget(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        onCloseAutoFocus={restoreMenuFocus}
        open={deactivateTarget !== null}
        title={t('users.confirmations.deactivateTitle')}
        description={
          deactivateTarget
            ? t('users.confirmations.deactivateDescription', {
                displayName: deactivateTarget.display_name,
              })
            : undefined
        }
        confirmLabel={t('users.actions.deactivate')}
        cancelLabel={t('shared.confirm.cancel')}
        destructive
        pending={deactivateUser.isPending}
        onConfirm={() => void confirmDeactivate()}
        onOpenChange={(open) => {
          if (!open && !deactivateUser.isPending) setDeactivateTarget(null)
        }}
      />
    </>
  )
}
