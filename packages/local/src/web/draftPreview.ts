/**
 * What a draft in <str-post-outbox> is and holds (#1034). The outbox keeps drafts of any kind (a
 * post, a manifest, a chat's message) and draws none of them: a package that can registers how.
 */

import type { OutboxItem } from '../item';

/** Opens a draft in full where its preview is, or closes it again */
export interface DraftOpening {
  isOpen: boolean;
  toggle: () => void;
}

export interface DraftPreview {
  /** What it is, beside its state, e.g. "Manifest" */
  about?: string;
  /** Draws it in place of its title (a Lit template) */
  view: (opening: DraftOpening) => unknown;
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
