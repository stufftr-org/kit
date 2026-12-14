/**
 * @stufftr/plugins/attached - Field actions on the text a field is attached to (#598)
 *
 * A field attached to a text field (`attachTo`, the short form of an `extract` action) works
 * there through its plugin's field actions: `prepareFormData` runs their extraction (hashtags,
 * links, mentions from the text) before the post is built; a composer offers their completion,
 * paste, drop and toolbar buttons on the text field (`attachedActions`). Framework-free.
 */

import { attachedTo, EXTRACT_ACTION, fieldsAttachedTo } from '@stufftr/manifest/manifestActions';
import type { ActionPlace, ActionTrigger, NostrPostManifest } from '@stufftr/manifest/types';
import { type Action, type ExtractAction, fieldActions, registerAction } from './actions';
import type { PostField } from './types';

// `attachTo` stands for this action; its work is done by the attached field's plugin
registerAction({
  id: EXTRACT_ACTION,
  label: 'Read from text',
  trigger: 'input',
  input: {
    type: 'object',
    required: ['from', 'to'],
    properties: { from: { type: 'string' }, to: { type: 'string' } },
    additionalProperties: false,
  },
});

/**
 * The form data with every field's extraction run (`trigger: 'input'` field actions), in field
 * order, each seeing the earlier ones' results; `from` is the text field it is attached to
 */
export function prepareFormData(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>
): Record<string, unknown> {
  const enriched: Record<string, unknown> = { ...formData };
  for (const field of manifest.fields) {
    const from = attachedTo(manifest, field.id);
    for (const action of fieldActions<ExtractAction>(field.uiPlugin, { trigger: 'input' })) {
      Object.assign(enriched, action.run({ field, formData: enriched, ...(from ? { from } : {}) }));
    }
  }
  return enriched;
}

/** A field action offered on a text field, with the attached field it works for */
export interface AttachedAction<T extends Action = Action> {
  action: T;
  field: PostField;
}

/** The field actions of the fields attached to `textFieldId`, with a trigger or at a place */
export function attachedActions<T extends Action = Action>(
  manifest: NostrPostManifest,
  textFieldId: string,
  when: { trigger: ActionTrigger } | { place: ActionPlace }
): AttachedAction<T>[] {
  return fieldsAttachedTo(manifest, textFieldId).flatMap((field) =>
    fieldActions<T>(field.uiPlugin, when).map((action) => ({ action, field }))
  );
}
