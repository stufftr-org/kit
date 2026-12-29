/** @stufftr/plugin-markdown/react - Markdown as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrMarkdownInput as StrMarkdownInputElement,
  StrMarkdownView as StrMarkdownViewElement,
} from './web';
import type { StrMarkdownLive as StrMarkdownLiveElement } from './web/live';
import type { StrMarkdownWysiwyg as StrMarkdownWysiwygElement } from './web/wysiwyg';

/** The input of a `StrMarkdown` field */
export const StrMarkdownInput = /* @__PURE__ */ fieldInput<StrMarkdownInputElement>(
  'str-markdown-input',
  () => import('./web')
);

/** A `StrMarkdown` field’s value */
export const StrMarkdownView = /* @__PURE__ */ strComponent<StrMarkdownViewElement>(
  'str-markdown-view',
  () => import('./web')
);

/** An editor that shows Markdown formatted while typing */
export const StrMarkdownLive = /* @__PURE__ */ strComponent<StrMarkdownLiveElement>(
  'str-markdown-live',
  () => import('./web/live')
);

/** An editor without Markdown signs */
export const StrMarkdownWysiwyg = /* @__PURE__ */ strComponent<StrMarkdownWysiwygElement>(
  'str-markdown-wysiwyg',
  () => import('./web/wysiwyg')
);
