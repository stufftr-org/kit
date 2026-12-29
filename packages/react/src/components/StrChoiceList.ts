import { strComponent } from '@stufftr/ui/react';
import type { StrChoiceList as StrChoiceListElement } from '@stufftr/ui/web/choice-list';

const EVENTS = { onChange: 'change' } as const;

/** One of a few options, each with a description */
export const StrChoiceList = /* @__PURE__ */ strComponent<StrChoiceListElement, typeof EVENTS>(
  'str-choice-list',
  () => import('@stufftr/ui/web/choice-list'),
  EVENTS
);
