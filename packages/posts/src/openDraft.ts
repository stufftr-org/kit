import type { OutboxItem } from '@stufftr/local';
import { browserOutbox } from '@stufftr/local/browser';
import { draftForComposer, type OpenedDraft } from './drafts';

/** A draft of the browser outbox for a composer (`manifest`/`manifestRef`, `prefill`, `draftId`) */
export const openDraft = (item: OutboxItem): Promise<OpenedDraft> =>
  draftForComposer(browserOutbox(), item);
