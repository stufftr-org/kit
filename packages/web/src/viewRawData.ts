import '@stufftr/ui/web/event-data';
import type { EventFact } from '@stufftr/ui/web/event-data';
import { html, type TemplateResult } from 'lit';

/** The parts of an event the section shows; unsigned events have no id yet */
interface RawEvent {
  id?: string;
  pubkey: string;
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

/**
 * User-facing text of a post's "All data" section. Apps can override it with
 * `StrPost`'s `messages` property (e.g. from a translation library).
 */
export interface RawDataMessages {
  /** Summary of the collapsed section with everything the event contains */
  allData: (tagCount: number) => string;
  kind: string;
  author: string;
  eventId: string;
  created: string;
  tags: string;
  content: string;
}

export const DEFAULT_RAW_DATA_MESSAGES: RawDataMessages = {
  allData: (tagCount) => `All data (${tagCount} tag${tagCount === 1 ? '' : 's'})`,
  kind: 'Kind',
  author: 'Author',
  eventId: 'Event ID',
  created: 'Created',
  tags: 'Tags',
  content: 'Content',
};

/**
 * Everything the event contains, collapsed below the clean, manifest-based rendering: so data the
 * manifest doesn't show (extra tags, raw content) stays visible on demand. The post menu's raw
 * data panel draws its facts and tags with the same `<str-event-data>`.
 */
export function renderRawData(event: RawEvent, m: RawDataMessages): TemplateResult {
  const facts: EventFact[] = [
    { label: m.kind, value: String(event.kind) },
    { label: m.author, value: event.pubkey, code: true },
    ...(event.id ? [{ label: m.eventId, value: event.id, code: true }] : []),
    { label: m.created, value: new Date(event.created_at * 1000).toLocaleString() },
  ];
  return html`
    <details class="view-raw">
      <summary>${m.allData(event.tags.length)}</summary>
      <str-event-data
        .facts=${facts}
        .tags=${event.tags}
        .messages=${{ tags: m.tags }}
      ></str-event-data>
      ${event.content ? html`<h4>${m.content}</h4><pre class="str-code">${event.content}</pre>` : ''}
    </details>
  `;
}
