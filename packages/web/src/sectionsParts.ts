/**
 * Template parts of <str-post-sections>: a section's view (a registered one, else the list),
 * the built-in list (wiki pages opening on demand, posts as short texts opening in full), and
 * the "Add" composer's prefill.
 */

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { type AggregateValue, schemaRange } from '@stufftr/manifest/aggregate';
import type { Aggregation, NostrPostManifest, PostSection } from '@stufftr/manifest/types';
import { isListField, listValue } from '@stufftr/manifest/valueSchema';
import { viewForKind, viewForSection } from '@stufftr/plugins/views';
import { type AlsoLinkOption, addressOf, postSnippet } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import type { SectionsMessages } from './sectionsMessages';

/** A pubkey as its profile name, else a short npub */
const authorName = (pubkey: string, names: ReadonlyMap<string, string>): string =>
  names.get(pubkey) ?? `${(encodeNpub(pubkey) ?? pubkey).slice(0, 12)}…`;

const titleOf = (e: SignedEvent): string =>
  e.tags.find((t) => t[0] === 'title')?.[1] ?? e.tags.find((t) => t[0] === 'd')?.[1] ?? '';

/** Loads an item's full view into its row only when it's opened */
const openItem = (e: Event, item: SignedEvent) => {
  const details = e.target as HTMLDetailsElement;
  if (!details.open || details.querySelector('.item-view')) return;
  const address = addressOf(item);
  const kindView = address ? viewForKind(item.kind) : undefined;
  const view = document.createElement(kindView?.tagName ?? 'str-post-view') as HTMLElement & {
    address?: string;
    event?: SignedEvent;
  };
  view.className = 'item-view';
  if (kindView && address) view.address = address;
  else view.event = item;
  details.appendChild(view);
};

/** The built-in list: each item a row that opens its full view */
export const renderList = (
  items: readonly SignedEvent[],
  names: ReadonlyMap<string, string>,
  m: SectionsMessages
): TemplateResult =>
  html`${items.map((item) => {
    const date = new Date(item.created_at * 1000).toLocaleDateString();
    const summary =
      item.kind === 30818
        ? titleOf(item)
        : html`<div>${postSnippet(item) || titleOf(item)}</div>
          <div class="byline">${m.byline(authorName(item.pubkey, names), date)}</div>`;
    return html`<details class="item" @toggle=${(e: Event) => openItem(e, item)}>
    <summary>${summary}</summary>
  </details>`;
  })}`;

/** A section's view: the registered one (with `items`, `section`, `relays`), else the list */
export const renderView = (
  section: PostSection,
  items: SignedEvent[],
  relays: string[],
  list: () => TemplateResult
): TemplateResult => {
  const registered =
    section.view && section.view !== 'list' ? viewForSection(section.view) : undefined;
  if (!registered?.tagName) return list();
  const tag = unsafeStatic(registered.tagName);
  return staticHtml`<${tag} .items=${items} .section=${section} .relays=${relays}></${tag}>`;
};

/** What "Add" fills in: the field linking the page (a list for a field taking several) */
export const addPrefill = (
  section: PostSection,
  manifest: NostrPostManifest,
  linkValue: unknown
): Record<string, unknown> => {
  const fieldId = section.add?.field;
  if (!fieldId || linkValue === undefined) return {};
  const field = manifest.fields.find((f) => f.id === fieldId);
  return { [fieldId]: field && isListField(field) ? listValue(linkValue) : linkValue };
};

/** "Also show on": the pages "Add" can link too (`add.also`), as checkboxes */
export const renderAlso = (
  options: AlsoLinkOption[],
  ticked: ReadonlySet<string>,
  m: SectionsMessages,
  onTick: (address: string, on: boolean) => void
): TemplateResult | typeof nothing =>
  options.length === 0
    ? nothing
    : html`<fieldset class="also" part="also">
        <legend class="str-label">${m.alsoShowOn}</legend>
        ${options.map(
          (o) => html`<label class="also-page">
            <input
              type="checkbox"
              class="str-checkbox"
              .checked=${ticked.has(o.address)}
              @change=${(e: Event) => onTick(o.address, (e.target as HTMLInputElement).checked)}
            />
            ${o.label}
          </label>`
        )}
      </fieldset>`;

/** One aggregate result as text: `count` as a total, others with their field's label and maximum */
const aggregateText = (
  entry: Aggregation,
  value: AggregateValue,
  manifest: NostrPostManifest | undefined,
  m: SectionsMessages
): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value === 'object') {
    const groups = Object.entries(value).filter(
      (pair): pair is [string, number] => pair[1] !== undefined
    );
    return groups.length ? m.grouped(entry.as, groups) : undefined;
  }
  if ('formula' in entry) return m.aggregate(entry.as, value, undefined);
  if (entry.op === 'count') return m.count(value);
  const field = manifest?.fields.find((f) => f.id === entry.field);
  const label = field?.metadata?.label ?? entry.field ?? entry.as;
  const max = entry.normalize ? 1 : schemaRange(field)?.[1];
  return m.aggregate(label, value, max);
};

/** The numbers line, when the section has `aggregate` */
export const renderStats = (
  section: PostSection,
  values: Readonly<Record<string, AggregateValue>> | undefined,
  manifest: NostrPostManifest | undefined,
  m: SectionsMessages
): TemplateResult | typeof nothing => {
  if (!values || !section.aggregate?.length) return nothing;
  const texts = section.aggregate.flatMap((entry) => {
    const text = aggregateText(entry, values[entry.as], manifest, m);
    return text ? [text] : [];
  });
  return texts.length ? html`<div class="stats">${texts.join(m.statsSeparator)}</div>` : nothing;
};
