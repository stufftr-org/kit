import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrAggregate as StrAggregateElement } from '@stufftr/web/render';
import { registered } from './registry';

const EVENTS = { onChange: 'str-aggregate-change' } as const;

/** Numbers over posts, e.g. an average rating */
export const StrAggregate: StrComponent<StrAggregateElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrAggregateElement, typeof EVENTS>(
    'str-aggregate',
    registered('str-aggregate'),
    EVENTS
  );
