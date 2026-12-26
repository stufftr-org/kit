import { strComponent } from '@stufftr/ui/react';
import type { StrSegmented as StrSegmentedElement } from '@stufftr/ui/web/segmented';

const EVENTS = { onChange: 'str-segmented-change' } as const;

/** One of a few options as a row of buttons */
export const StrSegmented = /* @__PURE__ */ strComponent<StrSegmentedElement, typeof EVENTS>(
  'str-segmented',
  () => import('@stufftr/ui/web/segmented'),
  EVENTS
);
