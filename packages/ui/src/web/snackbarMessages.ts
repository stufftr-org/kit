/** User-facing text of `<str-snackbar>`, with English defaults apps can override (`messages`) */

export interface SnackbarMessages {
  dismiss: string;
}

export const DEFAULT_SNACKBAR_MESSAGES: SnackbarMessages = {
  dismiss: 'Dismiss',
};
