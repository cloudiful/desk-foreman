import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { DialogFrame, type ConfirmDialogProps } from '@cloudiful/ui/overlay'
import { Button } from '@cloudiful/ui/controls'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  pending = false,
  destructive = false,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => !pending && onOpenChange(next)}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="cfui-modal-backdrop" />
        <AlertDialog.Content
          className="cfui-modal"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <DialogFrame
            title={
              <AlertDialog.Title asChild>
                <span>{title}</span>
              </AlertDialog.Title>
            }
            description={
              description ? (
                <AlertDialog.Description asChild>
                  <span>{description}</span>
                </AlertDialog.Description>
              ) : undefined
            }
            footer={
              <>
                <AlertDialog.Cancel asChild>
                  <Button disabled={pending} variant="secondary">
                    {cancelLabel}
                  </Button>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Button
                    disabled={pending}
                    variant={destructive ? 'destructive' : 'primary'}
                    onClick={(event) => {
                      event.preventDefault()
                      onConfirm()
                    }}
                  >
                    {confirmLabel}
                  </Button>
                </AlertDialog.Action>
              </>
            }
          />
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
