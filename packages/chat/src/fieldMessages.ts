/**
 * Values of field plugins (a location, a date, a rating) in messages. They are only ever part of
 * the message, so in a private chat they are encrypted with it; plugins' publish hooks don't run.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { pluginRegistry } from '@stufftr/plugins/registry';
import type { FieldType, PostField } from '@stufftr/plugins/types';
import type { ChatField } from './chatForm';
import { typedContent, typedMessage } from './messages';
import type { MessageDraft, Rumor } from './types';

/** The message type */
export const FIELD_MESSAGE = 'stufftr/field';

const FIELD_ID = 'value';

const typeOf = (plugin: string): FieldType => {
  const type = pluginRegistry.get(plugin)?.type;
  return (Array.isArray(type) ? type[0] : type) ?? 'string';
};

const fieldOf = (plugin: string, label?: string, field?: ChatField): PostField => ({
  ...field,
  id: FIELD_ID,
  type: field?.type ?? typeOf(plugin),
  uiPlugin: plugin,
  mapTo: { kind: 1, target: 'tag', tagName: plugin },
  metadata: { ...field?.metadata, ...(label ? { label } : {}) },
});

/**
 * A form with the plugin's field (`<str-post-fields>`), with the chat form's field config when
 * given; its value is `value`
 */
export const fieldForm = (plugin: string, label: string, field?: ChatField): NostrPostManifest => ({
  id: `chat-${plugin}`,
  version: '1.0.0',
  fields: [fieldOf(plugin, label, field)],
});

const textOf = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value);

/** Plugins whose views load nothing from other servers: shown without asking */
export const loadsNothing = (plugin: string): boolean => ['date', 'stars'].includes(plugin);

/** The value as a message; `label`: what it's about. Other clients show its text. */
export const fieldMessage = (plugin: string, value: unknown, label: string): MessageDraft => {
  const text = pluginRegistry.get(plugin)?.formatValue?.(value) ?? textOf(value);
  return typedMessage({ type: FIELD_MESSAGE, data: { plugin, value, label } }, `${label}: ${text}`);
};

export interface FieldValue {
  plugin: string;
  value: unknown;
  field: PostField;
  /** What the value is about */
  label: string;
}

/** The plugin value a message carries */
export function fieldValueOf(message: Pick<Rumor, 'tags'>): FieldValue | undefined {
  const typed = typedContent(message);
  if (typed?.type !== FIELD_MESSAGE) return undefined;
  const { plugin, value, label } = (typed.data ?? {}) as Record<string, unknown>;
  if (typeof plugin !== 'string') return undefined;
  return { plugin, value, field: fieldOf(plugin), label: typeof label === 'string' ? label : '' };
}
