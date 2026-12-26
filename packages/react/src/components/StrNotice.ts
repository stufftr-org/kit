import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrNotice as StrNoticeElement } from '@stufftr/ui/web/notice';

const EVENTS = { onHide: 'str-hide' } as const;

/** Something the reader should know, which they can hide */
export const StrNotice: StrComponent<StrNoticeElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrNoticeElement, typeof EVENTS>(
    'str-notice',
    () => import('@stufftr/ui/web/notice'),
    EVENTS
  );
