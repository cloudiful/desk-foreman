import type { MessageSchema } from './schema'
import applications from './applications'
import audit from './audit'
import auth from './auth'
import dashboard from './dashboard'
import operations from './operations'
import runnerManagers from './runnerManagers'
import users from './users'
import workspaceBindings from './workspaceBindings'

const enUS = {
  app: {
    errorBoundary: {
      title: 'The page could not be rendered',
      description: 'Reload the page to recover the application.',
      reload: 'Reload',
    },
  },
  shell: {
    productName: 'Desk Foreman',
    subtitle: 'Control plane',
    navigation: {
      overview: 'Overview',
      users: 'Users',
      applications: 'Applications',
      runnerManagers: 'Runner managers',
      operations: 'Operations',
      bindings: 'Bindings',
      audit: 'Audit log',
    },
    settings: 'Settings',
    changePassword: 'Change password',
    signOut: 'Sign out',
    openNavigation: 'Open navigation',
    openUserMenu: 'Open user menu',
    language: 'Language',
    languages: {
      enUS: 'English',
      zhCN: 'Simplified Chinese',
    },
    user: 'User',
    notFound: {
      title: 'Page not found',
      description: 'The requested page does not exist.',
    },
  },
  auth,
  dashboard,
  audit,
  users,
  applications,
  runnerManagers,
  operations,
  workspaceBindings,
  shared: {
    actions: { more: 'More actions' },
    requestFailed: 'Request failed',
    duration: {
      seconds: '{value}s',
      minutes: '{value}m',
      hours: '{value}h',
    },
    confirm: {
      close: 'Close',
      cancel: 'Cancel',
      confirm: 'Confirm',
    },
    dataTable: {
      noData: 'No data',
      nothingToShow: 'Nothing to show yet.',
      loading: 'Loading…',
    },
    empty: {
      noData: 'No data',
    },
    pagination: 'Page {page} of {totalPages}',
    paginationPrev: 'Previous page',
    paginationNext: 'Next page',
    paginationLabel: 'Pagination',
    paginationSize: 'Rows per page',
    paginationGoTo: 'Go to page {page}',
    sortBy: 'Sort by {column}',
    errorAlert: {
      description: 'The request failed. Check the details and try again.',
      retry: 'Retry',
    },
    token: {
      copyAriaLabel: 'Copy token',
      copied: 'Token copied',
      create: 'Create token',
      revoke: 'Revoke',
      createTitle: 'Create a token',
      copyTitle: 'Copy this token now',
      copyDescription:
        'The full token is shown only once and cannot be retrieved later.',
      active: 'Active tokens',
      created: 'Created {time}',
      expires: 'expires {time}',
      noScopes: 'no scopes',
      pagination: 'Page {page} of {totalPages}',
      tokenName: 'Token name',
      scopes: 'Scopes',
      expiresAt: 'Expires at',
      optional: 'Optional',
      revokeAriaLabel: 'Revoke {tokenName}',
      createdNotification: 'Token created',
      revokedNotification: 'Token revoked',
    },
    notifications: {
      copied: 'Copied',
      copyFailed: 'Copy failed',
    },
    status: {
      online: 'Online',
      offline: 'Offline',
      active: 'Active',
      inactive: 'Inactive',
      disabled: 'Disabled',
      success: 'Success',
      failure: 'Failure',
      failed: 'Failed',
      error: 'Error',
      running: 'Running',
      pending: 'Pending',
      idle: 'Idle',
      stale: 'Stale',
      archived: 'Archived',
      expired: 'Expired',
      cleanup_failed: 'Cleanup failed',
      removed: 'Removed',
      cancelled: 'Cancelled',
      timed_out: 'Timed out',
      exited: 'Exited',
      ready: 'Ready',
      unknown: 'Unknown',
    },
  },
} satisfies MessageSchema

export default enUS
