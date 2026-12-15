import { LoadingState } from '@cloudiful/ui/feedback'
import { FormField } from '@cloudiful/ui/form'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  createApplicationTokenMutation,
  deleteApplicationTokenMutation,
  listApplicationTokensOptions,
  listApplicationTokensQueryKey,
  type ApplicationResponse,
  type ApplicationTokenResponse,
  type CreateApplicationTokenResponse,
} from '@/api/generated'
import { errorMessage } from '@/api/http'
import {
  SENSITIVE_MUTATION_KEYS,
  useSensitiveMutation,
} from '@/lib/sensitive-mutation'
import { useSession } from '@/features/auth/session-context'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ErrorAlert } from '@/components/error-alert'
import { TokenReveal } from '@/components/token-reveal'
import { ScopeCheckboxGroup } from '@/components/scope-checkbox-group'
import { TablePagination } from '@/components/table-pagination'
import { TokenCards } from '@/features/access/token-cards'
import { TOKEN_SCOPES, type TokenScope } from '@/features/access/scopes'
import { firstError } from '@/lib/form-errors'
import { PAGE_SIZE, pageCount, pageOffset } from '@/utils/pagination'
import { Button, Input } from '@cloudiful/ui/controls'
import { Dialog } from '@cloudiful/ui/overlay'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'

interface ApplicationTokensDialogProps {
  application: ApplicationResponse
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: ComponentProps<typeof Dialog>['onCloseAutoFocus']
}

export function ApplicationTokensDialog({
  application,
  onOpenChange,
  onCloseAutoFocus,
}: ApplicationTokensDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { sessionEpoch, isSessionCurrent } = useSession()
  const revokeReturnTarget = useRef<HTMLButtonElement | null>(null)
  const mountedRef = useRef(true)
  const submittingRef = useRef(false)
  const [page, setPage] = useState(1)
  const [revealedToken, setRevealedToken] =
    useState<CreateApplicationTokenResponse | null>(null)
  const [revokeTarget, setRevokeTarget] =
    useState<ApplicationTokenResponse | null>(null)

  const tokensQuery = useQuery(
    listApplicationTokensOptions({
      query: {
        application_id: application.application_id,
        limit: PAGE_SIZE,
        offset: pageOffset(page, PAGE_SIZE),
      },
    }),
  )

  const { mutation: createToken, discard: discardCreateToken } =
    useSensitiveMutation({
      ...createApplicationTokenMutation(),
      mutationKey: SENSITIVE_MUTATION_KEYS.createApplicationToken,
    })
  const deleteToken = useMutation({ ...deleteApplicationTokenMutation() })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const form = useForm({
    defaultValues: {
      token_name: '',
      scopes: [...TOKEN_SCOPES] as TokenScope[],
      expires_at: '',
    },
    onSubmit: async ({ value }) => {
      const epoch = sessionEpoch
      submittingRef.current = true
      try {
        const result = await createToken.mutateAsync({
          body: {
            application_id: application.application_id,
            token_name: value.token_name.trim(),
            scopes: value.scopes,
            expires_at: value.expires_at
              ? new Date(value.expires_at).toISOString()
              : null,
          },
        })
        if (!isSessionCurrent(epoch) || !mountedRef.current) return
        setRevealedToken(result)
        form.reset()
        discardCreateToken()
        toast.success(t('shared.token.createdNotification'))
        await queryClient.invalidateQueries({
          queryKey: listApplicationTokensQueryKey({
            query: { application_id: application.application_id },
          }),
        })
      } catch (error) {
        if (!isSessionCurrent(epoch) || !mountedRef.current) return
        toast.error(t('applications.errors.createToken'), {
          description: errorMessage(
            error,
            t('applications.errors.createToken'),
          ),
        })
        discardCreateToken()
      } finally {
        submittingRef.current = false
      }
    },
  })

  function clearRevealedToken(): void {
    setRevealedToken(null)
    discardCreateToken()
  }

  function close(): void {
    if (submittingRef.current) return
    clearRevealedToken()
    setRevokeTarget(null)
    form.reset()
    onOpenChange(false)
  }

  async function confirmRevoke(): Promise<void> {
    if (!revokeTarget) return
    try {
      await deleteToken.mutateAsync({
        path: { token_id: revokeTarget.token_id },
      })
      toast.success(t('shared.token.revokedNotification'), {
        description: revokeTarget.token_name,
      })
      setRevokeTarget(null)
      await queryClient.invalidateQueries({
        queryKey: listApplicationTokensQueryKey({
          query: { application_id: application.application_id },
        }),
      })
    } catch (error) {
      toast.error(t('applications.errors.revokeToken'), {
        description: errorMessage(error, t('applications.errors.revokeToken')),
      })
    }
  }

  const rows = tokensQuery.data?.items ?? []
  const total = tokensQuery.data?.total ?? 0
  const totalPages = pageCount(total, PAGE_SIZE)
  useEffect(() => {
    if (tokensQuery.isSuccess && page > totalPages) setPage(totalPages)
  }, [tokensQuery.isSuccess, page, totalPages])

  return (
    <>
      <Dialog
        open
        onOpenChange={(next) => {
          if (!next) close()
        }}

        onCloseAutoFocus={onCloseAutoFocus}
        className="w-2xl"
        footer={
          <>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={close}
                >
                  {t('shared.confirm.cancel')}
                </Button>
              )}
            </form.Subscribe>
          </>
        }
        closeLabel={t('shared.confirm.close')}
        title={t('applications.tokens.title')}
        description={
          <>
            {application.name} · #{application.application_id}
          </>
        }
      >
        <div className="space-y-6">
          <div className="space-y-4 rounded-lg border p-4">
            <div className="text-sm font-semibold">
              {t('shared.token.createTitle')}
            </div>
            <form
              id="application-token-form"
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                event.stopPropagation()
                submittingRef.current = true
                void form.handleSubmit().finally(() => {
                  submittingRef.current = false
                })
              }}
            >
              <FieldGroup>
                <form.Field
                  name="token_name"
                  validators={{
                    onSubmit: ({ value }) =>
                      value.trim()
                        ? undefined
                        : t('applications.validation.tokenNameRequired'),
                  }}
                >
                  {(field) => (
                    <FormField
                      htmlFor="application-token-name"
                      label={t('shared.token.tokenName')}
                      error={
                        firstError(field.state.meta.errors) && (
                          <span role="alert">
                            {firstError(field.state.meta.errors)}
                          </span>
                        )
                      }
                      errorId="application-token-name-error"
                    >
                      <Input
                        className="w-full"
                        id="application-token-name"
                        aria-describedby={
                          firstError(field.state.meta.errors)
                            ? 'application-token-name-error'
                            : undefined
                        }
                        name="token_name"
                        autoComplete="off"
                        placeholder={t('applications.placeholders.tokenName')}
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

                <form.Field name="scopes">
                  {(field) => (
                    <Field>
                      <FieldLabel>{t('shared.token.scopes')}</FieldLabel>
                      <ScopeCheckboxGroup
                        idPrefix="application-token-scope"
                        value={field.state.value}
                        onChange={field.handleChange}
                      />
                    </Field>
                  )}
                </form.Field>

                <form.Field name="expires_at">
                  {(field) => (
                    <FormField
                      htmlFor="application-token-expires"
                      label={t('shared.token.expiresAt')}
                      hint={t('shared.token.optional')}
                      hintId="application-token-expires-hint"
                    >
                      <Input
                        className="w-full"
                        id="application-token-expires"
                        aria-describedby="application-token-expires-hint"
                        name="expires_at"
                        type="datetime-local"
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                      />
                    </FormField>
                  )}
                </form.Field>
              </FieldGroup>

              <form.Subscribe
                selector={(state) =>
                  [state.canSubmit, state.isSubmitting] as const
                }
              >
                {([canSubmit, isSubmitting]) => (
                  <Button
                    type="submit"
                    form="application-token-form"
                    className="w-full"
                    disabled={!canSubmit || isSubmitting}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    {t('shared.token.create')}
                  </Button>
                )}
              </form.Subscribe>
            </form>
          </div>

          {revealedToken ? (
            <TokenReveal
              token={revealedToken.token}
              onDismiss={clearRevealedToken}
            />
          ) : null}

          {tokensQuery.error ? (
            <ErrorAlert
              error={errorMessage(
                tokensQuery.error,
                t('applications.errors.loadTokens'),
              )}
              onRetry={() => void tokensQuery.refetch()}
            />
          ) : null}

          <div>
            <div className="mb-2 text-sm font-semibold">
              {t('shared.token.active')}
            </div>
            {tokensQuery.isPending ? (
              <LoadingState>{t('shared.dataTable.loading')}</LoadingState>
            ) : tokensQuery.error && !rows.length ? null : (
              <TokenCards
                tokens={rows}
                emptyLabel={t('applications.tokens.noTokens')}
                onRevoke={(token, trigger) => {
                  revokeReturnTarget.current = trigger ?? null
                  setRevokeTarget(token)
                }}
              />
            )}
            <TablePagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        onCloseAutoFocus={(event) => {
          const target = revokeReturnTarget.current
          revokeReturnTarget.current = null
          if (target?.isConnected) {
            event.preventDefault()
            target.focus()
          }
        }}
        open={revokeTarget !== null}
        title={t('applications.confirmations.revokeTitle')}
        description={
          revokeTarget
            ? t('applications.confirmations.revokeDescription', {
                tokenName: revokeTarget.token_name,
              })
            : undefined
        }
        confirmLabel={t('shared.token.revoke')}
        cancelLabel={t('shared.confirm.cancel')}
        destructive
        pending={deleteToken.isPending}
        onConfirm={() => void confirmRevoke()}
        onOpenChange={(open) => {
          if (!open && !deleteToken.isPending) setRevokeTarget(null)
        }}
      />
    </>
  )
}
