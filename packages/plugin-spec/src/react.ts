/** @stufftr/plugin-spec/react - A manifest’s spec as React components */

import { strComponent } from '@stufftr/ui/react';
import type { StrSpecInput as StrSpecInputElement, StrSpecView as StrSpecViewElement } from './web';
import type { StrSpecEditor as StrSpecEditorElement } from './web/specEditor';

const SPEC_INPUT_EVENTS = { onChange: 'str-value-changed', onIssues: 'str-field-issues' } as const;

/** The input of a `StrSpec` field */
export const StrSpecInput = /* @__PURE__ */ strComponent<
  StrSpecInputElement,
  typeof SPEC_INPUT_EVENTS
>('str-spec-input', () => import('./web'), SPEC_INPUT_EVENTS);

/** The spec, read only */
export const StrSpecView = /* @__PURE__ */ strComponent<StrSpecViewElement>(
  'str-spec-view',
  () => import('./web')
);

const SPEC_EDITOR_EVENTS = {
  onSpecChange: 'str-spec-change',
  onSpecViewChange: 'str-spec-view-change',
} as const;

/** Edits a json-render spec */
export const StrSpecEditor = /* @__PURE__ */ strComponent<
  StrSpecEditorElement,
  typeof SPEC_EDITOR_EVENTS
>('str-spec-editor', () => import('./web/specEditor'), SPEC_EDITOR_EVENTS);
