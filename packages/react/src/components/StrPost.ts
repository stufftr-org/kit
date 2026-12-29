import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrPost as StrPostElement } from '@stufftr/web/render';
import { registered } from './registry';

const EVENTS = {
  onPublished: 'str-post-published',
  onQueued: 'str-post-queued',
  onStatus: 'str-post-status',
  onEditRequest: 'str-post-edit-request',
  onSuggestions: 'str-post-suggestions',
  onStateChange: 'str-state-change',
} as const;

/**
 * A post: composed, edited or shown, with its card in view mode. `onStateChange` gets its values as
 * they're typed
 */
export const StrPost: StrComponent<StrPostElement, typeof EVENTS> = /* @__PURE__ */ strComponent<
  StrPostElement,
  typeof EVENTS
>('str-post', registered('str-post'), EVENTS);
