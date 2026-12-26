import { strComponent } from '@stufftr/ui/react';
import type { StrActivity as StrActivityElement } from '@stufftr/web/activity';
import { withRegistry } from './registry';

/** What is being signed, uploaded and published */
export const StrActivity = /* @__PURE__ */ strComponent<StrActivityElement>(
  'str-activity',
  withRegistry(() => import('@stufftr/web/activity'))
);
