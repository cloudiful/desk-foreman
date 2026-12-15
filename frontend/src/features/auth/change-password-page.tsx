import { FormField } from '@cloudiful/ui/form'
import { useForm } from '@tanstack/react-form'
import { Check, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert } from '@cloudiful/ui/feedback'
import { Button, Input } from '@cloudiful/ui/controls'
import { Card, CardContent } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { errorMessage } from '@/api/http'
import { useSession } from './session-context'

const MINIMUM_PASSWORD_LENGTH = 8

function firstError(errors: readonly unknown[]): string | undefined {
  const error = errors[0]
  return typeof error === 'string' && error ? error : undefined
}

export function ChangePasswordPage() {
  const { t } = useTranslation()
  const { changePassword, user } = useSession()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')

  const form = useForm({
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
    onSubmit: async ({ value }) => {
      setServerError('')
      try {
        await changePassword({
          current_password: value.current_password,
          new_password: value.new_password,
        })
        form.reset()
        navigate('/', { replace: true })
      } catch (error) {
        setServerError(
          errorMessage(error, t('auth.errors.changePasswordFailed')),
        )
      }
    },
  })

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg">
            <KeyRound className="size-6" aria-hidden="true" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight">
              {t('auth.changePassword.title')}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {user?.must_change_password
                ? t('auth.changePassword.subtitle')
                : t('auth.changePassword.voluntarySubtitle')}
            </p>
          </div>
        </div>

        <Card>
          <CardContent>
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                event.stopPropagation()
                void form.handleSubmit()
              }}
            >
              <FieldGroup>
                <form.Field
                  name="current_password"
                  validators={{
                    onBlur: ({ value }) =>
                      value
                        ? undefined
                        : t('auth.changePassword.currentPasswordRequired'),
                  }}
                >
                  {(field) => (
                    <FormField
                      htmlFor="current_password"
                      label={t('auth.changePassword.currentPassword')}
                      error={
                        firstError(field.state.meta.errors) && (
                          <span role="alert">
                            {firstError(field.state.meta.errors)}
                          </span>
                        )
                      }
                      errorId="current_password-error"
                    >
                      <Input
                        className="w-full"
                        id="current_password"
                        aria-describedby={
                          firstError(field.state.meta.errors)
                            ? 'current_password-error'
                            : undefined
                        }
                        name="current_password"
                        type="password"
                        autoComplete="current-password"
                        placeholder={t('auth.login.passwordPlaceholder')}
                        value={field.state.value}
                        aria-invalid={
                          firstError(field.state.meta.errors) ? true : undefined
                        }
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={field.handleBlur}
                      />
                    </FormField>
                  )}
                </form.Field>

                <form.Field
                  name="new_password"
                  validators={{
                    onBlur: ({ value }) =>
                      value.length >= MINIMUM_PASSWORD_LENGTH
                        ? undefined
                        : t('auth.changePassword.minimumLength'),
                  }}
                >
                  {(field) => (
                    <FormField
                      htmlFor="new_password"
                      label={t('auth.changePassword.newPassword')}
                      hint={t('auth.changePassword.newPasswordHint')}
                      hintId="new_password-hint"
                      error={
                        firstError(field.state.meta.errors) && (
                          <span role="alert">
                            {firstError(field.state.meta.errors)}
                          </span>
                        )
                      }
                      errorId="new_password-error"
                    >
                      <Input
                        className="w-full"
                        id="new_password"
                        aria-describedby={
                          firstError(field.state.meta.errors)
                            ? 'new_password-hint new_password-error'
                            : 'new_password-hint'
                        }
                        name="new_password"
                        type="password"
                        autoComplete="new-password"
                        value={field.state.value}
                        aria-invalid={
                          firstError(field.state.meta.errors) ? true : undefined
                        }
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={field.handleBlur}
                      />
                    </FormField>
                  )}
                </form.Field>

                <form.Field
                  name="confirm_password"
                  validators={{
                    onBlur: ({ value, fieldApi }) => {
                      const newPassword =
                        fieldApi.form.getFieldValue('new_password')
                      if (!value) return t('auth.login.required')
                      if (value !== newPassword) {
                        return t('auth.changePassword.mismatch')
                      }
                      return undefined
                    },
                  }}
                >
                  {(field) => (
                    <FormField
                      htmlFor="confirm_password"
                      label={t('auth.changePassword.confirmPassword')}
                      error={
                        firstError(field.state.meta.errors) && (
                          <span role="alert">
                            {firstError(field.state.meta.errors)}
                          </span>
                        )
                      }
                      errorId="confirm_password-error"
                    >
                      <Input
                        className="w-full"
                        id="confirm_password"
                        aria-describedby={
                          firstError(field.state.meta.errors)
                            ? 'confirm_password-error'
                            : undefined
                        }
                        name="confirm_password"
                        type="password"
                        autoComplete="new-password"
                        value={field.state.value}
                        aria-invalid={
                          firstError(field.state.meta.errors) ? true : undefined
                        }
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={field.handleBlur}
                      />
                    </FormField>
                  )}
                </form.Field>
              </FieldGroup>

              {serverError ? (
                <Alert density="compact" tone="danger">
                  {serverError}
                </Alert>
              ) : null}

              <form.Subscribe
                selector={(state) =>
                  [state.canSubmit, state.isSubmitting] as const
                }
              >
                {([canSubmit, isSubmitting]) => (
                  <Button type="submit" disabled={!canSubmit}>
                    <Check className="size-4" aria-hidden="true" />
                    {isSubmitting
                      ? t('shared.dataTable.loading')
                      : t('auth.changePassword.changePassword')}
                  </Button>
                )}
              </form.Subscribe>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
