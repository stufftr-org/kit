import type { StrAggregate as StrAggregateElement } from '@stufftr/web/render';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onChange: 'str-aggregate-change' } as const;

/** Numbers over posts, e.g. an average rating */
export const StrAggregate: StrComponent<StrAggregateElement, typeof EVENTS> = strComponent<
  StrAggregateElement,
  typeof EVENTS
>('str-aggregate', 'str-aggregate', EVENTS);
