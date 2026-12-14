/**
 * The chat input as a form, like a post composer's manifest: its text field is the text box, a
 * media field adds photos and files, and every other field is a value to attach (a place, a
 * date), each with its plugin's own input and config. `plugins="markdown,media,geo"` is a
 * shorthand for the usual form.
 */

import type { FieldType, NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { getField } from '@stufftr/plugins/fields';

/** A field of the chat's form: what a post field has, without where it goes in an event */
export type ChatField = Pick<PostField, 'id' | 'type' | 'uiPlugin'> &
  Partial<Omit<PostField, 'id' | 'type' | 'uiPlugin'>>;

export interface ChatForm extends Partial<Omit<NostrPostManifest, 'fields'>> {
  fields: readonly ChatField[];
}

/** The text field's id */
export const TEXT_FIELD = 'content';

/** Plugins that only change how messages look (links as players, people's names): no input */
export const VIEW_ONLY_PLUGINS: readonly string[] = ['links', 'profile'];

/** The plugins of a chat unless it names others */
export const DEFAULT_CHAT_PLUGINS: readonly string[] = [
  'markdown',
  'media',
  'links',
  'profile',
  'geo',
];

/**
 * What chat changes in a plugin's defaults: a place shared with people is exact (a geohash of 9
 * characters, a few meters, not a public post's street), and any file can be sent
 */
const CHAT_DEFAULTS: Record<string, Record<string, unknown>> = {
  geo: { precision: 9 },
  media: { accept: ['*/*'] },
};

/** The type a field plugin holds (a list for media, `string[]`), `string` when not registered */
export const pluginType = (plugin: string): FieldType => {
  const type = getField(plugin)?.type;
  return (Array.isArray(type) ? type[0] : type) ?? 'string';
};

/** The form a plugin list stands for: the text (Markdown with `markdown`), files, then the rest */
export function chatFormOf(plugins: readonly string[]): ChatForm {
  const text: ChatField = {
    id: TEXT_FIELD,
    type: 'string',
    uiPlugin: plugins.includes('markdown') ? 'markdown' : 'text',
  };
  const others = plugins
    .filter((p) => p !== 'markdown' && !VIEW_ONLY_PLUGINS.includes(p))
    .map(
      (p): ChatField => ({
        id: p,
        type: pluginType(p),
        uiPlugin: p,
        ...(CHAT_DEFAULTS[p] ? { input: CHAT_DEFAULTS[p] } : {}),
      })
    );
  return { fields: [text, ...others] };
}

export interface ChatFormParts {
  /** The text box */
  text: ChatField;
  /** Photos and files */
  files?: ChatField;
  /** Values to attach, under + */
  attach: readonly ChatField[];
}

/** What each field of the form is in the input */
export function formParts(form: ChatForm): ChatFormParts {
  const text = form.fields.find((f) => f.id === TEXT_FIELD) ?? {
    id: TEXT_FIELD,
    type: 'string',
    uiPlugin: 'text',
  };
  const files = form.fields.find((f) => f.uiPlugin === 'media');
  const attach = form.fields.filter(
    (f) => f !== text && f !== files && !VIEW_ONLY_PLUGINS.includes(f.uiPlugin)
  );
  return { text, ...(files ? { files } : {}), attach };
}

/** Whether the text box formats Markdown */
export const writesMarkdown = (form: ChatForm): boolean =>
  formParts(form).text.uiPlugin === 'markdown';

/**
 * The plugins whose views show in messages: `view` if given (`*`: all), else the form's plugins
 * and the view-only ones
 */
export function viewPluginsOf(form: ChatForm, view?: readonly string[]): readonly string[] {
  if (view) return view;
  const own = form.fields.map((f) => f.uiPlugin).filter((p) => p !== 'text');
  return [...new Set([...own, ...VIEW_ONLY_PLUGINS])];
}

/** Whether messages show this plugin's view */
export const showsPlugin = (view: readonly string[], plugin: string): boolean =>
  view.includes('*') || view.includes(plugin);

/** A form from JSON (the `input` attribute), or an error to show */
export function parseChatForm(json: string): ChatForm | undefined {
  try {
    const value: unknown = JSON.parse(json);
    const fields = (value as { fields?: unknown })?.fields;
    if (!Array.isArray(fields)) return undefined;
    const valid = fields.every(
      (f: unknown) =>
        typeof f === 'object' &&
        f !== null &&
        typeof (f as ChatField).id === 'string' &&
        typeof (f as ChatField).uiPlugin === 'string'
    );
    return valid ? (value as ChatForm) : undefined;
  } catch {
    return undefined;
  }
}
