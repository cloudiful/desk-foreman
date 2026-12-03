import { AppShell as SharedAppShell } from '@cloudiful/ui'
import {
  Activity,
  AppWindow,
  FolderTree,
  Hammer,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Settings,
  ScrollText,
  ServerCog,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/http'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTheme } from '@/lib/theme-context'
import { PageActionsContext } from './page-actions'
import { useSession } from '@/features/auth/session-context'

interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  adminOnly: boolean
}

export function AppShell() {
  const { t, i18n } = useTranslation()
  const { mode } = useTheme()
  const { user, logout } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [navOpen, setNavOpen] = useState(false)
  const [actionTarget, setActionTarget] = useState<HTMLDivElement | null>(null)

  const navItems: NavItem[] = [
    {
      path: '/',
      label: t('shell.navigation.overview'),
      icon: LayoutDashboard,
      adminOnly: false,
    },
    {
      path: '/admin/users',
      label: t('shell.navigation.users'),
      icon: Users,
      adminOnly: true,
    },
    {
      path: '/admin/applications',
      label: t('shell.navigation.applications'),
      icon: AppWindow,
      adminOnly: true,
    },
    {
      path: '/admin/runner-managers',
      label: t('shell.navigation.runnerManagers'),
      icon: ServerCog,
      adminOnly: true,
    },
    {
      path: '/admin/operations',
      label: t('shell.navigation.operations'),
      icon: Activity,
      adminOnly: true,
    },
    {
      path: '/admin/workspace-bindings',
      label: t('shell.navigation.bindings'),
      icon: FolderTree,
      adminOnly: true,
    },
    {
      path: '/admin/audit',
      label: t('shell.navigation.audit'),
      icon: ScrollText,
      adminOnly: true,
    },
  ]

  const visibleItems = navItems.filter(
    (item) => !item.adminOnly || user?.is_admin,
  )

  function isActive(path: string): boolean {
    if (path === '/') return location.pathname === '/'
    return (
      location.pathname === path || location.pathname.startsWith(`${path}/`)
    )
  }

  const title = isActive('/settings')
    ? t('shell.settings')
    : (visibleItems.find((item) => isActive(item.path))?.label ??
      t('shell.productName'))

  async function handleLogout(): Promise<void> {
    try {
      await logout()
    } catch (error) {
      toast.error(errorMessage(error, t('auth.errors.logoutFailed')))
    }
    navigate('/login', { replace: true })
  }

  const items = visibleItems.map((item) => {
    const Icon = item.icon
    return {
      key: item.path,
      href: item.path,
      label: item.label,
      icon: <Icon className="size-4.5" aria-hidden="true" />,
      match: item.path === '/' ? ('exact' as const) : ('prefix' as const),
    }
  })

  const footer = (
    <div>
      <Link
        to="/settings"
        aria-label={t('shell.settings')}
        title={t('shell.settings')}
        onClick={() => setNavOpen(false)}
        className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      >
        <Settings className="size-4.5" aria-hidden="true" />
        <span className="desk-shell-footer-label">{t('shell.settings')}</span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={t('shell.openUserMenu')}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
              {(user?.display_name ?? user?.login_name ?? t('shell.user'))
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <span className="desk-shell-footer-label truncate">
              {user?.display_name ?? user?.login_name ?? t('shell.user')}
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start">
          <DropdownMenuLabel>
            {user?.display_name ?? user?.login_name ?? t('shell.user')}
          </DropdownMenuLabel>
          {user?.email ? (
            <div className="px-2 py-1 text-xs text-muted-foreground">
              {user.email}
            </div>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              setNavOpen(false)
              navigate('/change-password')
            }}
          >
            <KeyRound aria-hidden="true" />
            {t('shell.changePassword')}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => void handleLogout()}
          >
            <LogOut aria-hidden="true" />
            {t('shell.signOut')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <PageActionsContext.Provider value={actionTarget}>
      <SharedAppShell
        items={items}
        pathname={location.pathname}
        theme={mode}
        locale={i18n.language}
        mobileOpen={navOpen}
        onMobileOpenChange={setNavOpen}
        brand={
          <span className="flex items-center gap-2.5">
            <Hammer className="size-5 shrink-0" aria-hidden="true" />
            <span className="desk-shell-brand-label">
              {t('shell.productName')}
            </span>
          </span>
        }
        brandHref="/"
        renderLink={(_item, children, { href, ...props }) => (
          <Link to={href} {...props}>
            {children}
          </Link>
        )}
        header={
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
              {title}
            </h2>
            <div
              ref={setActionTarget}
              className="flex shrink-0 items-center gap-2"
            />
          </div>
        }
        footer={footer}
      >
        <Outlet />
      </SharedAppShell>
    </PageActionsContext.Provider>
  )
}
