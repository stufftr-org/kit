/** Views of field plugins and manifests in messages; their code loads when a message needs it */

import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { fetchManifestByATag } from '@stufftr/manifest/lookup';
import { getField } from '@stufftr/plugins/fields';
import { type FieldValue, fieldForm } from '../fieldMessages';
import { FORM_ANSWER } from '../forms';
import type { TypedContent } from '../messages';
import type { ChatMessage } from '../types';

export async function loadPlugin(plugin: string): Promise<void> {
  const { ensurePluginsForManifest } = await import('@stufftr/web');
  await ensurePluginsForManifest(fieldForm(plugin, plugin));
}

export async function fieldView(value: FieldValue): Promise<HTMLElement | undefined> {
  await loadPlugin(value.plugin);
  const plugin = getField(value.plugin);
  if (!plugin?.viewTagName) return plugin?.renderView?.(value.value, value.field);
  const view = document.createElement(plugin.viewTagName);
  return Object.assign(view, { value: value.value, field: value.field });
}

/** The message's data as a post made with its manifest would look; nothing is published */
export async function manifestView(
  message: ChatMessage,
  { type, data, manifest: address }: TypedContent
): Promise<HTMLElement | undefined> {
  if (!address || typeof data !== 'object' || data === null) return undefined;
  await import('@stufftr/web/post');
  const manifest = (await fetchManifestByATag(address))?.manifest;
  if (!manifest) return undefined;
  const { id, pubkey, created_at } = message;
  if (type === FORM_ANSWER) {
    // A form has no event of its own: the message stands for it, with the values as they are
    return Object.assign(document.createElement('str-post'), {
      mode: 'view',
      postType: address,
      event: { kind: message.kind, content: '', tags: [], sig: '', id, pubkey, created_at },
      values: data,
      hideParts: ['card', 'author', 'menu'],
    });
  }
  const made = coordinateEvents(manifest, data as Record<string, unknown>);
  if (!made.success) return undefined;
  const [event, ...linkedEvents] = made.data.events.map((e) => ({ ...e, id, pubkey, created_at }));
  if (!event) return undefined;
  const view = document.createElement('str-post');
  return Object.assign(view, {
    mode: 'view',
    postType: address,
    event,
    linkedEvents,
    hideParts: ['menu'],
  });
}
