/** User-facing text of `<str-notice>`, with English defaults apps can override (`messages`) */

export interface NoticeMessages {
  hide: string;
  /** What `kind="beta"` says when the notice has no text of its own */
  beta: string;
}

export const DEFAULT_NOTICE_MESSAGES: NoticeMessages = {
  hide: 'Hide',
  beta: 'This is a beta. Data can get lost or not reach your other devices, so keep a copy of what matters.',
};
