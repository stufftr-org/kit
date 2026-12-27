/**
 * The events and publishing types of a `StrPost` (#695, #698), apart from publishing itself so
 * `<str-post>` names them without loading the renderer, the outbox or consent
 */

import type { PublishOutcome, PublishRequest } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';

/** Fired on a `StrPost` element as publishing goes (it shows the state) */
export const POST_STATUS_EVENT = 'str-post-status';
/** Fired (bubbling) from a `StrPost` element after its post was published */
export const POST_PUBLISHED_EVENT = 'str-post-published';

export interface PostStatusDetail {
  /** `queued`: in the outbox, timed or uploading its files later; `saved`: as a draft */
  state: 'publishing' | 'published' | 'queued' | 'refused' | 'saved';
  message?: string;
  /** A timed post's time (unix seconds) */
  sendAt?: number;
}

/** Fired (bubbling) from a `StrPost` element when its post was put in the outbox (the item) */
export const POST_QUEUED_EVENT = 'str-post-queued';

/**
 * Fired (bubbling, across shadow roots) when a manifest was saved as a draft: detail `{ address }`,
 * where it is known on this device from now on (`followManifestDrafts`)
 */
export const MANIFEST_DRAFT_EVENT = 'str-manifest-draft';

export interface PostPublishedDetail {
  events: SignedEvent[];
  afterPublishErrors: Error[];
}

/** What the app gives for publishing: all of `PublishRequest` but the post and its values */
export type PublishSettings = Omit<PublishRequest, 'post' | 'values' | 'output'>;

/**
 * Publishes a post's values instead of `publishPost`; `unsigned` gives the events it would publish,
 * unsigned, for the post's "Event to publish" (Q40 on #560), else they're built from the fields
 */
export type Publisher = ((request: PublishRequest) => Promise<PublishOutcome>) & {
  unsigned?: (
    request: Pick<PublishRequest, 'values'>
  ) => { events: { kind: number; tags: string[][]; content: string }[] } | { problems: string[] };
};
