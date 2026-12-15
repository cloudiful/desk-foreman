import { FormField } from '@cloudiful/ui/form'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  createApplicationMutation,
  listApplicationsQueryKey,
  updateApplicationMutation,
  type ApplicationResponse,
  type CreateApplicationRequest,
  type UpdateApplicationRequest,
} from '@/api/generated'
import { errorMessage } from '@/api/http'
import { firstError } from '@/lib/form-errors'
import { ScopeCheckboxGroup } from '@/components/scope-checkbox-group'
import {
  TOKEN_SCOPES,
  knownScopes,
  unknownScopes,
  type TokenScope,
} from '@/features/access/scopes'
import { Alert } from '@cloudiful/ui/feedback'
import { Badge, Button, Input } from '@cloudiful/ui/controls'
import { Dialog } from '@cloudiful/ui/overlay'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'

function toNumberOrNull(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

interface ApplicationFormDialogProps {
  application: ApplicationResponse | null
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: ComponentProps<typeof Dialog>['onCloseAutoFocus']
}

export function ApplicationFormDialog({
  application,
  onOpenChange,
  onCloseAutoFocus,
}: ApplicationFormDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState('')
  const isEdit = application !== null
  const retainedScopes = application
    ? unknownScopes(application.default_scopes)
    : []

  const createApplication = useMutation({ ...createApplicationMutation() })
  const updateApplication = useMutation({ ...updateApplicationMutation() })

  function validateLimit(value: string): string | undefined {
    if (!value.trim()) return undefined
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed < 0) {
      return t('applications.validation.limitNonNegative')
    }
    return undefined
  }

  const form = useForm({
    defaultValues: {
      name: application?.name ?? '',
      workspace_template: application?.workspace_template ?? '',
      default_shell: application?.default_shell ?? '/bin/bash',
      scopes: (application
        ? knownScopes(application.default_scopes)
        : [...TOKEN_SCOPES]) as TokenScope[],
      max_timeout_ms:
        application?.max_timeout_ms !== null &&
        application?.max_timeout_ms !== undefined
          ? String(application.max_timeout_ms)
          : '',
      max_output_bytes:
        application?.max_output_bytes !== null &&
        application?.max_output_bytes !== undefined
          ? String(application.max_output_bytes)
          : '',
      max_file_bytes:
        application?.max_file_bytes !== null &&
        application?.max_file_bytes !== undefined
          ? String(application.max_file_bytes)
          : '',
      max_sessions:
        application?.max_sessions !== null &&
        application?.max_sessions !== undefined
          ? String(application.max_sessions)
          : '',
      network_enabled: application?.network_enabled ?? true,
      is_active: application?.is_active ?? true,
    },
    onSubmit: async ({ value }) => {
      setServerError('')
      const common = {
        name: value.name.trim(),
        workspace_template: value.workspace_template.trim() || null,
        default_shell: value.default_shell.trim() || null,
        default_scopes: [...value.scopes, ...retainedScopes],
        max_timeout_ms: toNumberOrNull(value.max_timeout_ms),
        max_output_bytes: toNumberOrNull(value.max_output_bytes),
        max_file_bytes: toNumberOrNull(value.max_file_bytes),
        max_sessions: toNumberOrNull(value.max_sessions),
        network_enabled: value.network_enabled,
      }
      try {
        if (isEdit && application) {
          const body: UpdateApplicationRequest = {
            ...common,
            is_active: value.is_active,
          }
          await updateApplication.mutateAsync({
            path: { application_id: application.application_id },
            body,
          })
          toast.success(t('applications.notifications.updated'), {
            description: common.name,
          })
        } else {
          const body: CreateApplicationRequest = common
          await createApplication.mutateAsync({ body })
          toast.success(t('applications.notifications.created'), {
            description: common.name,
          })
        }
        await queryClient.invalidateQueries({
          queryKey: listApplicationsQueryKey(),
        })
        onOpenChange(false)
      } catch (error) {
        setServerError(errorMessage(error, t('applications.errors.save')))
      }
    },
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!form.state.isSubmitting) onOpenChange(next)
      }}

      onCloseAutoFocus={onCloseAutoFocus}
      className="w-2xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            disabled={form.state.isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            {t('shared.confirm.cancel')}
          </Button>
          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting] as const}
          >
            {([canSubmit, isSubmitting]) => (
              <Button
                type="submit"
                form="application-form"
                disabled={!canSubmit || isSubmitting}
              >
                {isEdit
                  ? t('applications.actions.saveChanges')
                  : t('applications.actions.create')}
              </Button>
            )}
          </form.Subscribe>
        </>
      }
      closeLabel={t('shared.confirm.close')}
      title={
        isEdit
          ? t('applications.drawer.editTitle')
          : t('applications.drawer.createTitle')
      }
      description={
        isEdit
          ? t('applications.drawer.editDescription')
          : t('applications.drawer.createDescription')
      }
    >
      <form
        id="application-form"
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <div className="space-y-4">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('applications.sections.general')}
          </div>

          <FieldGroup>
            <form.Field
              name="name"
              validators={{
                onBlur: ({ value }) =>
                  value.trim()
                    ? undefined
                    : t('applications.validation.nameRequired'),
                onSubmit: ({ value }) =>
                  value.trim()
                    ? undefined
                    : t('applications.validation.nameRequired'),
              }}
            >
              {(field) => (
                <FormField
                  htmlFor="application-name"
                  label={t('applications.fields.name')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="application-name-error"
                >
                  <Input
                    className="w-full"
                    id="application-name"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'application-name-error'
                        : undefined
                    }
                    name="name"
                    autoComplete="off"
                    placeholder={t('applications.placeholders.name')}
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

            <form.Field name="workspace_template">
              {(field) => (
                <FormField
                  htmlFor="application-workspace-template"
                  label={t('applications.fields.workspaceTemplate')}
                  hint={t('applications.hints.workspaceTemplate')}
                  hintId="application-workspace-template-hint"
                >
                  <Input
                    className="w-full"
                    id="application-workspace-template"
                    aria-describedby="application-workspace-template-hint"
                    name="workspace_template"
                    autoComplete="off"
                    placeholder={t(
                      'applications.placeholders.workspaceTemplate',
                    )}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormField>
              )}
            </form.Field>

            <form.Field name="default_shell">
              {(field) => (
                <FormField
                  htmlFor="application-default-shell"
                  label={t('applications.fields.defaultShell')}
                >
                  <Input
                    className="w-full"
                    id="application-default-shell"
                    name="default_shell"
                    autoComplete="off"
                    placeholder={t('applications.placeholders.defaultShell')}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormField>
              )}
            </form.Field>

            <form.Field name="scopes">
              {(field) => (
                <Field>
                  <FieldLabel>{t('shared.token.scopes')}</FieldLabel>
                  <ScopeCheckboxGroup
                    idPrefix="application-scope"
                    value={field.state.value}
                    onChange={field.handleChange}
                  />
                  {retainedScopes.length ? (
                    <div className="space-y-1">
                      <FieldDescription>
                        {t('applications.retainedScopes', {
                          scopes: retainedScopes.join(', '),
                        })}
                      </FieldDescription>
                      <div className="flex flex-wrap gap-1">
                        {retainedScopes.map((scope) => (
                          <Badge key={scope}>{scope}</Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </Field>
              )}
            </form.Field>
          </FieldGroup>
        </div>

        <div className="space-y-4">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('applications.sections.resourceLimits')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <form.Field
              name="max_timeout_ms"
              validators={{ onSubmit: ({ value }) => validateLimit(value) }}
            >
              {(field) => (
                <FormField
                  htmlFor="application-max-timeout"
                  label={t('applications.fields.maxTimeout')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="application-max-timeout-error"
                >
                  <Input
                    className="w-full"
                    id="application-max-timeout"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'application-max-timeout-error'
                        : undefined
                    }
                    name="max_timeout_ms"
                    type="number"
                    min="0"
                    placeholder={t('applications.placeholders.unlimited')}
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
              name="max_output_bytes"
              validators={{ onSubmit: ({ value }) => validateLimit(value) }}
            >
              {(field) => (
                <FormField
                  htmlFor="application-max-output"
                  label={t('applications.fields.maxOutput')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="application-max-output-error"
                >
                  <Input
                    className="w-full"
                    id="application-max-output"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'application-max-output-error'
                        : undefined
                    }
                    name="max_output_bytes"
                    type="number"
                    min="0"
                    placeholder={t('applications.placeholders.unlimited')}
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
              name="max_file_bytes"
              validators={{ onSubmit: ({ value }) => validateLimit(value) }}
            >
              {(field) => (
                <FormField
                  htmlFor="application-max-file"
                  label={t('applications.fields.maxFile')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="application-max-file-error"
                >
                  <Input
                    className="w-full"
                    id="application-max-file"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'application-max-file-error'
                        : undefined
                    }
                    name="max_file_bytes"
                    type="number"
                    min="0"
                    placeholder={t('applications.placeholders.unlimited')}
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
              name="max_sessions"
              validators={{ onSubmit: ({ value }) => validateLimit(value) }}
            >
              {(field) => (
                <FormField
                  htmlFor="application-max-sessions"
                  label={t('applications.fields.maxSessions')}
                  error={
                    firstError(field.state.meta.errors) && (
                      <span role="alert">
                        {firstError(field.state.meta.errors)}
                      </span>
                    )
                  }
                  errorId="application-max-sessions-error"
                >
                  <Input
                    className="w-full"
                    id="application-max-sessions"
                    aria-describedby={
                      firstError(field.state.meta.errors)
                        ? 'application-max-sessions-error'
                        : undefined
                    }
                    name="max_sessions"
                    type="number"
                    min="0"
                    placeholder={t('applications.placeholders.unlimited')}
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
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <form.Field name="network_enabled">
              {(field) => (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium">
                      {t('applications.fields.networkAccess')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t('applications.hints.networkAccess')}
                    </div>
                  </div>
                  <Switch
                    checked={field.state.value}
                    aria-label={t('applications.fields.networkAccess')}
                    onCheckedChange={field.handleChange}
                  />
                </div>
              )}
            </form.Field>
            {isEdit ? (
              <form.Field name="is_active">
                {(field) => (
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium">
                        {t('applications.fields.active')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t('applications.hints.active')}
                      </div>
                    </div>
                    <Switch
                      checked={field.state.value}
                      aria-label={t('applications.fields.active')}
                      onCheckedChange={field.handleChange}
                    />
                  </div>
                )}
              </form.Field>
            ) : null}
          </div>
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
