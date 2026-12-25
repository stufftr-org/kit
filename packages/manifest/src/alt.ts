/**
 * @stufftr/manifest/alt - The `alt` tag (NIP-31) of the events a manifest publishes (#476)
 *
 * An event of a kind another client doesn't know carries a short summary in `alt`, which that
 * client shows instead of nothing or raw JSON. A manifest sets it with a template
 * (`{ pattern, mode }`, `@stufftr/manifest/template`, usually in `text` mode): on a publish format
 * for its kinds, else on the post for every kind; without one it is generated (`altDefault`).
 * Kind 1 gets none: its content is the text.
 */

import type { NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { generatedAlt } from './altDefault';
import type { Template } from './template';
import { fillTemplate } from './templateFill';
import type { FormData, NostrPostManifest } from './types';

/** Kinds whose content is the text (NIP-31 isn't for them) */
const TEXT_KINDS: ReadonlySet<number> = new Set([1]);

/**
 * The `alt` template for one kind: that of the selected publish format when it publishes the
 * kind, else of the first format that does, else the manifest's
 */
export function altTemplate(
  manifest: NostrPostManifest,
  kind: number,
  selectedFormatId?: string
): Template | undefined {
  const formats = (manifest.publishFormats ?? []).filter((f) => f.kinds.includes(kind));
  const format = formats.find((f) => f.id === selectedFormatId) ?? formats[0];
  return format?.alt ?? manifest.alt;
}

/** The `alt` text of a kind's event from the post's values; undefined for none */
export function eventAlt(
  manifest: NostrPostManifest,
  kind: number,
  formData: FormData,
  selectedFormatId?: string
): string | undefined {
  if (TEXT_KINDS.has(kind)) return undefined;
  const template = altTemplate(manifest, kind, selectedFormatId);
  if (!template) return generatedAlt(manifest, formData);
  return fillTemplate(template, formData, manifest.fields) || undefined;
}

/** The event with its `alt` tag, unless it has one (a field may map to `alt`) or gets none */
export function withAlt(
  event: UnsignedNostrEvent,
  manifest: NostrPostManifest,
  formData: FormData,
  selectedFormatId?: string
): UnsignedNostrEvent {
  if (event.tags.some((tag) => tag[0] === 'alt')) return event;
  const alt = eventAlt(manifest, event.kind, formData, selectedFormatId);
  if (!alt) return event;
  const tag: NostrTag = ['alt', alt];
  return { ...event, tags: [...event.tags, tag] };
}
