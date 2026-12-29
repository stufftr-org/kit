/**
 * What a draft in <str-post-outbox> is and holds (#1034). The outbox keeps drafts of any kind (a
 * post, a manifest, a chat's message) and draws none of them: a package that can registers how.
 */

import type { OutboxItem } from '../item';

export interface DraftPreview {
  /** What it is, beside its state, e.g. "Manifest" */
  about?: string;
  /** Draws it (a Lit template); called while it is open only */
  view: () => unknown;
}

export type PreviewDraft = (item: OutboxItem) => DraftPreview | undefined;

// Module state: one for the page
let preview: PreviewDraft | undefined;

/** Registers how drafts are shown; `undefined` takes it away */
export function setDraftPreview(next: PreviewDraft | undefined): void {
  preview = next;
}

export const previewOf: PreviewDraft = (item) =>
  item.state === 'draft' ? preview?.(item) : undefined;
