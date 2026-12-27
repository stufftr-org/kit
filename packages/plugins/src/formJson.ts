/**
 * @stufftr/plugins - A manifest's form data as JSON, with the field plugins
 *
 * `@stufftr/manifest/formJson` with the registered plugins: each plugin describes its field's
 * value (`jsonSchema`), and its `resolve` field action turns the JSON's value into the field's
 * (looking up pages by name, #598). E.g. an AI's structured output about a post becomes a
 * composer's prefill.
 */

import type { Result } from '@stufftr/core/helpers/result';
import {
  formJsonSchema as coreFormJsonSchema,
  parseFormJson as coreParseFormJson,
  type FormJson,
  type JsonSchema,
} from '@stufftr/manifest/formJson';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { fieldActions, type ResolveAction } from './actions';
import { getField } from './fields';
import type { FieldPlugin, FormJsonSuggestion } from './types';

type GetPlugin = (id: string) => FieldPlugin | undefined;

const defaultGetPlugin: GetPlugin = (id) => getField(id);

/**
 * The JSON Schema of `manifest`'s form data, with the registered plugins' schemas. Fields of a
 * plugin without `jsonSchema` are left out; fields without a plugin, or whose `jsonSchema` gives
 * undefined (built-in inputs: text, textarea, number, select, checkbox), get their type's schema.
 */
export const formJsonSchema = (
  manifest: NostrPostManifest,
  getPlugin: GetPlugin = defaultGetPlugin
): JsonSchema =>
  coreFormJsonSchema(manifest, {
    fieldSchema: (field) => {
      const plugin = getPlugin(field.uiPlugin);
      if (!plugin) return undefined;
      return plugin.jsonSchema ? plugin.jsonSchema(field) : null;
    },
  });

/** Form data parsed from JSON, with what the user may do next */
export interface ParsedFormJson extends FormJson {
  /** Per field, its plugin's suggestions (e.g. create the page of a name that has none) */
  suggestions: Record<string, FormJsonSuggestion[]>;
}

/**
 * Form data from JSON in `formJsonSchema`'s shape (text, possibly wrapped in prose or code
 * fences, or already parsed): empty values dropped, and each field's `resolve` field action
 * applied (they may look things up on relays).
 */
export const parseFormJson = async (
  manifest: NostrPostManifest,
  input: unknown
): Promise<Result<ParsedFormJson>> => {
  const parsed = coreParseFormJson(manifest, input);
  if (!parsed.success) return parsed;
  const { formData } = parsed.data;
  const suggestions: Record<string, FormJsonSuggestion[]> = {};
  const resolved = { ...formData };
  await Promise.all(
    manifest.fields.map(async (field) => {
      const [resolve] = fieldActions<ResolveAction>(field.uiPlugin, { trigger: 'resolve' });
      if (!resolve || !(field.id in formData)) return;
      const result = await resolve.run({ value: formData[field.id], field });
      if (result.value === undefined) delete resolved[field.id];
      else resolved[field.id] = result.value;
      if (result.suggestions?.length) suggestions[field.id] = result.suggestions;
    })
  );
  return { success: true, data: { ...parsed.data, formData: resolved, suggestions } };
};
