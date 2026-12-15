import { FormField } from '@cloudiful/ui/form'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  createRunnerManagerMutation,
  listRunnerManagersQueryKey,
  updateRunnerManagerMutation,
  type CreateRunnerManagerRequest,
  type RunnerManagerResponse,
  type UpdateRunnerManagerRequest,
} from '@/api/generated'
import { errorMessage } from '@/api/http'
import { firstError } from '@/lib/form-errors'
import {
  SENSITIVE_MUTATION_KEYS,
  useSensitiveMutation,
} from '@/lib/sensitive-mutation'
import { useSession } from '@/features/auth/session-context'
import { Alert } from '@cloudiful/ui/feedback'
import { Button, Input } from '@cloudiful/ui/controls'
import { Dialog } from '@cloudiful/ui/overlay'
import { FieldGroup } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'

const DEFAULT_ENDPOINT = 'http://desk-foreman-runner-manager:3001'

function toNumber(value: string, fallback: number): number {
  if (!value.trim()) return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

interface RunnerManagerFormDialogProps {
  manager: RunnerManagerResponse | null
  onCreatedToken: (token: string) => void
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: ComponentProps<typeof Dialog>['onCloseAutoFocus']
}

export function RunnerManagerFormDialog({
  manager,
  onCreatedToken,
  onOpenChange,
  onCloseAutoFocus,
}: RunnerManagerFormDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { sessionEpoch, isSessionCurrent } = useSession()
  const mountedRef = useRef(true)
  const submittingRef = useRef(false)
  const [serverError, setServerError] = useState('')
  const isEdit = manager !== null

  const { mutation: createManager, discard: discardCreateManager } =
    useSensitiveMutation({
      ...createRunnerManagerMutation(),
      mutationKey: SENSITIVE_MUTATION_KEYS.createRunnerManager,
    })
  const updateManager = useMutation({ ...updateRunnerManagerMutation() })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const form = useForm({
    defaultValues: {
      name: manager?.name ?? '',
      endpoint: manager?.endpoint ?? DEFAULT_ENDPOINT,
      access_token: '',
      image: manager?.image ?? 'desk-foreman-workspace-runner:local',
      host_workspace_root: manager?.host_workspace_root ?? '',
      network_enabled: manager?.network_enabled ?? false,
      enabled: manager?.enabled ?? true,
      max_output_bytes: String(manager?.max_output_bytes ?? 262144),
      max_timeout_ms: String(manager?.max_timeout_ms ?? 600000),
      max_sessions: String(manager?.max_sessions ?? 32),
      pids_limit: String(manager?.pids_limit ?? 256),
      memory_limit: manager?.memory_limit ?? '1g',
      cpu_limit: manager?.cpu_limit ?? '2',
    },
    onSubmit: async ({ value }) => {
      setServerError('')
      const common = {
        endpoint: value.endpoint.trim(),
        image: value.image.trim(),
        host_workspace_root: value.host_workspace_root.trim() || null,
        network_enabled: value.network_enabled,
        max_output_bytes: toNumber(value.max_output_bytes, 262144),
        max_timeout_ms: toNumber(value.max_timeout_ms, 600000),
        max_sessions: toNumber(value.max_sessions, 32),
        pids_limit: toNumber(value.pids_limit, 256),
        memory_limit: value.memory_limit.trim() || '1g',
        cpu_limit: value.cpu_limit.trim() || '2',
      }
      const epoch = sessionEpoch
      submittingRef.current = true
      try {
        if (isEdit && manager) {
          const body: UpdateRunnerManagerRequest = {
            ...common,
            enabled: value.enabled,
          }
          await updateManager.mutateAsync({
            path: { runner_manager_id: manager.runner_manager_id },
            body,
          })
          if (!isSessionCurrent(epoch) || !mountedRef.current) return
          toast.success(t('runnerManagers.notifications.updated'), {
            description: value.name.trim(),
          })
        } else {
          const body: CreateRunnerManagerRequest = {
            ...common,
            name: value.name.trim(),
            access_token: value.access_token.trim() || null,
          }
          const result = await createManager.mutateAsync({ body })
          if (!isSessionCurrent(epoch) || !mountedRef.current) return
          toast.success(t('runnerManagers.notifications.registered'), {
            description: value.name.trim(),
          })
          if (result.token) onCreatedToken(result.token)
          form.reset()
          discardCreateManager()
        }
        await queryClient.invalidateQueries({
          queryKey: listRunnerManagersQueryKey(),
        })
        if (!isSessionCurrent(epoch) || !mountedRef.current) return
        onOpenChange(false)
      } catch (error) {
        if (!isSessionCurrent(epoch) || !mountedRef.current) return
        setServerError(errorMessage(error, t('runnerManagers.errors.save')))
        if (!isEdit) discardCreateManager()
      } finally {
        submittingRef.current = false
      }
    },
  })

  function close(): void {
    if (submittingRef.current) return
    form.reset()
    discardCreateManager()
    onOpenChange(false)
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) close()
      }}

      onCloseAutoFocus={onCloseAutoFocus}
      className="w-3xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            disabled={form.state.isSubmitting}
            onClick={close}
          >
            {t('runnerManagers.actions.cancel')}
          </Button>
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting] as const}
          >
            {([canSubmit, isSubmitting]) => (
              <Button
                type="submit"
                form="runner-manager-form"
                disabled={!canSubmit || isSubmitting}
              >
                {isEdit
                  ? t('runnerManagers.actions.save')
                  : t('runnerManagers.actions.register')}
              </Button>
            )}
          </form.Subscribe>
        </>
      }
      closeLabel={t('shared.confirm.close')}
      title={
        isEdit
          ? t('runnerManagers.drawer.editTitle')
          : t('runnerManagers.drawer.createTitle')
      }
      description={
        isEdit
          ? t('runnerManagers.drawer.editDescription')
          : t('runnerManagers.drawer.createDescription')
      }
    >
      <form
        id="runner-manager-form"
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          submittingRef.current = true
          void form.handleSubmit().finally(() => {
            submittingRef.current = false
          })
        }}
      >
        <div className="space-y-4">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('runnerManagers.sections.connection')}
          </div>
          <FieldGroup>
            <form.Field
              name="name"
              validators={{
                onBlur: ({ value }) =>
                  value.trim()
                    ? undefined
                    : t('runnerManagers.validation.nameRequired'),
                onSubmit: ({ value }) =>
                  value.trim()
                    ? undefined
                    : t('runnerManagers.validation.nameRequired'),
              }}
            >
              {(field) => (
                <FormField
                  htmlFor="runner-manager-name"
                  label={t('runnerManagers.fields.name')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="runner-manager-name-error"
                >
                  <Input
                    className="w-full"
                    id="runner-manager-name"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'runner-manager-name-error'
                        : undefined
                    }
                    name="name"
                    autoComplete="off"
                    disabled={isEdit}
                    placeholder={t('runnerManagers.placeholders.name')}
                    value={field.state.value}
                    aria-invalid={
                      firstError(field.state.meta.errors) ? true : undefined
                    }
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                </FormField>
              )}
            </form.Field>

            <form.Field
              name="endpoint"
              validators={{
                onBlur: ({ value }) =>
                  value.trim()
                    ? undefined
                    : t('runnerManagers.validation.endpointRequired'),
                onSubmit: ({ value }) =>
                  value.trim()
                    ? undefined
                    : t('runnerManagers.validation.endpointRequired'),
              }}
            >
              {(field) => (
                <FormField
                  htmlFor="runner-manager-endpoint"
                  label={t('runnerManagers.fields.endpoint')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="runner-manager-endpoint-error"
                >
                  <Input
                    className="w-full"
                    id="runner-manager-endpoint"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'runner-manager-endpoint-error'
                        : undefined
                    }
                    name="endpoint"
                    autoComplete="off"
                    placeholder={t('runnerManagers.placeholders.endpoint')}
                    value={field.state.value}
                    aria-invalid={
                      firstError(field.state.meta.errors) ? true : undefined
                    }
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                </FormField>
              )}
            </form.Field>

            <form.Field name="host_workspace_root">
              {(field) => (
                <FormField
                  htmlFor="runner-manager-host-root"
                  label={t('runnerManagers.fields.hostWorkspaceRoot')}
                  hint={t('runnerManagers.hints.hostWorkspaceRoot')}
                  hintId="runner-manager-host-root-hint"
                >
                  <Input
                    className="w-full"
                    id="runner-manager-host-root"
                    aria-describedby="runner-manager-host-root-hint"
                    name="host_workspace_root"
                    autoComplete="off"
                    placeholder={t(
                      'runnerManagers.placeholders.hostWorkspaceRoot',
                    )}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormField>
              )}
            </form.Field>

            {!isEdit ? (
              <form.Field name="access_token">
                {(field) => (
                  <FormField
                    htmlFor="runner-manager-token"
                    label={t('runnerManagers.fields.existingToken')}
                    hint={t('runnerManagers.hints.existingToken')}
                    hintId="runner-manager-token-hint"
                  >
                    <Input
                      className="w-full"
                      id="runner-manager-token"
                      aria-describedby="runner-manager-token-hint"
                      name="access_token"
                      type="password"
                      autoComplete="off"
                      placeholder={t(
                        'runnerManagers.placeholders.existingToken',
                      )}
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                  </FormField>
                )}
              </form.Field>
            ) : null}

            {isEdit ? (
              <form.Field name="enabled">
                {(field) => (
                  <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                    <div>
                      <div className="text-sm font-medium">
                        {t('runnerManagers.fields.enabled')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t('runnerManagers.hints.enabled')}
                      </div>
                    </div>
                    <Switch
                      checked={field.state.value}
                      aria-label={t('runnerManagers.fields.enabled')}
                      onCheckedChange={field.handleChange}
                    />
                  </div>
                )}
              </form.Field>
            ) : null}
          </FieldGroup>
        </div>

        <div className="space-y-4">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('runnerManagers.sections.container')}
          </div>
          <FieldGroup>
            <form.Field name="image">
              {(field) => (
                <FormField
                  htmlFor="runner-manager-image"
                  label={t('runnerManagers.fields.runnerImage')}
                >
                  <Input
                    className="w-full"
                    id="runner-manager-image"
                    name="image"
                    autoComplete="off"
                    placeholder={t('runnerManagers.placeholders.runnerImage')}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormField>
              )}
            </form.Field>

            <form.Field name="network_enabled">
              {(field) => (
                <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                  <div>
                    <div className="text-sm font-medium">
                      {t('runnerManagers.fields.networkAccess')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t('runnerManagers.hints.networkAccess')}
                    </div>
                  </div>
                  <Switch
                    checked={field.state.value}
                    aria-label={t('runnerManagers.fields.networkAccess')}
                    onCheckedChange={field.handleChange}
                  />
                </div>
              )}
            </form.Field>
            <p className="text-xs text-muted-foreground">
              {t('runnerManagers.hints.imageAndNetwork')}
            </p>
          </FieldGroup>
        </div>

        <div className="space-y-4">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('runnerManagers.sections.resourceLimits')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                ['max_sessions', 'maxSessions', '1'],
                ['max_output_bytes', 'maxOutput', '0'],
                ['max_timeout_ms', 'maxTimeout', '0'],
                ['pids_limit', 'pidLimit', '0'],
              ] as const
            ).map(([name, label, min]) => (
              <form.Field key={name} name={name}>
                {(field) => (
                  <FormField
                    htmlFor={`runner-manager-${name}`}
                    label={t(`runnerManagers.fields.${label}`)}
                  >
                    <Input
                      className="w-full"
                      id={`runner-manager-${name}`}
                      name={name}
                      type="number"
                      min={min}
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                  </FormField>
                )}
              </form.Field>
            ))}

            <form.Field name="memory_limit">
              {(field) => (
                <FormField
                  htmlFor="runner-manager-memory"
                  label={t('runnerManagers.fields.memoryLimit')}
                >
                  <Input
                    className="w-full"
                    id="runner-manager-memory"
                    name="memory_limit"
                    autoComplete="off"
                    placeholder={t('runnerManagers.placeholders.memoryLimit')}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormField>
              )}
            </form.Field>

            <form.Field name="cpu_limit">
              {(field) => (
                <FormField
                  htmlFor="runner-manager-cpu"
                  label={t('runnerManagers.fields.cpuLimit')}
                >
                  <Input
                    className="w-full"
                    id="runner-manager-cpu"
                    name="cpu_limit"
                    autoComplete="off"
                    placeholder={t('runnerManagers.placeholders.cpuLimit')}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormField>
              )}
            </form.Field>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('runnerManagers.hints.limits')}
          </p>
        </div>

        {serverError ? (
          <Alert density="compact" tone="danger">
            {serverError}
          </Alert>
        ) : null}
      </form>
    </Dialog>
  )
}
