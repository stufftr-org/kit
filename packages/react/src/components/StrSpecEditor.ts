import type { StrSpecEditor as StrSpecEditorElement } from '@stufftr/plugin-spec/spec-editor';
import { withRegistry } from './registry';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onSpecChange: 'str-spec-change' } as const;

/** Edits a json-render spec */
export const StrSpecEditor: StrComponent<StrSpecEditorElement, typeof EVENTS> = strComponent<
  StrSpecEditorElement,
  typeof EVENTS
>(
  'str-spec-editor',
  withRegistry(() => import('@stufftr/plugin-spec/spec-editor')),
  EVENTS
);
