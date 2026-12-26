import { strComponent } from '@stufftr/ui/react';
import type { StrCopy as StrCopyElement } from '@stufftr/ui/web/copy';

const EVENTS = { onCopied: 'str-copied' } as const;

/** A button that copies text and says so */
export const StrCopy = /* @__PURE__ */ strComponent<StrCopyElement, typeof EVENTS>(
  'str-copy',
  () => import('@stufftr/ui/web/copy'),
  EVENTS
);
