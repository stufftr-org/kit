/**
 * User-facing text of <str-prompt-dialog>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations); `confirm-label` and `cancel-label` name one dialog's
 * buttons.
 */
export interface PromptDialogMessages {
  /** The primary action, when the dialog names none */
  confirm: string;
  cancel: string;
  /** The dialog's Close button */
  close: string;
}

export const DEFAULT_PROMPT_DIALOG_MESSAGES: PromptDialogMessages = {
  confirm: 'OK',
  cancel: 'Cancel',
  close: 'Close',
};
