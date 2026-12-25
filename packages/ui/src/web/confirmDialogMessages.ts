/**
 * User-facing text of <str-confirm-dialog>, with English defaults. Apps override any of it with
 * its `messages` property (e.g. translations); `confirm-label` and `cancel-label` name one dialog's
 * buttons.
 */
export interface ConfirmDialogMessages {
  /** The primary action, when the dialog names none */
  confirm: string;
  cancel: string;
  /** The dialog's Close button */
  close: string;
}

export const DEFAULT_CONFIRM_DIALOG_MESSAGES: ConfirmDialogMessages = {
  confirm: 'OK',
  cancel: 'Cancel',
  close: 'Close',
};
