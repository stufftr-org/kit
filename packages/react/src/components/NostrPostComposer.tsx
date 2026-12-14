/**
 * @stufftr/react - NostrPostComposer component
 *
 * React wrapper around the <str-post-composer> web component
 */

import type { OutboxItem } from '@stufftr/local';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { NostrPostSubmitDetail } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/web';
import '@stufftr/web'; // Register web components
import { useEffect, useRef } from 'react';

// Extend HTMLElement for the web component
interface NostrPostComposerElement extends HTMLElement {
  manifest?: NostrPostManifest;
  manifestRef?: string;
  dTag?: string;
  autoPublish?: boolean;
  relays?: string[];
  excludeFields?: string[];
  readonlyFields?: string[];
  prefill?: Record<string, unknown>;
  replyToEventId?: string;
  replyToPubkey?: string;
  drafts?: boolean;
  draftId?: string;
  schedule?: boolean;
  uploadLater?: boolean;
  advanced?: boolean;
  space?: string;
  rootEventId?: string;
  rootPubkey?: string;
}

// Declare the custom element for TypeScript/JSX
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'str-post-composer': React.DetailedHTMLProps<
        React.HTMLAttributes<NostrPostComposerElement>,
        NostrPostComposerElement
      > & {
        'auto-publish'?: boolean;
        drafts?: boolean;
        schedule?: boolean;
        'upload-later'?: boolean;
      };
    }
  }
}

export interface NostrPostComposerProps {
  /** Manifest defining the form fields (defaults to Kind 1 note) */
  manifest?: NostrPostManifest;
  /** Reference to the manifest on Nostr (a-tag value, e.g. '30078:<pubkey>:<d-tag>') */
  manifestRef?: string;
  /** Explicit d-tag for addressable events. Reuse it to update an existing editable post. */
  dTag?: string;
  /** Relay URLs to publish to */
  relays?: string[];
  /** Auto-publish events (uses NIP-07 window.nostr) */
  autoPublish?: boolean;
  /** Field IDs to completely exclude from the composer */
  excludeFields?: string[];
  /** Field IDs to show as read-only */
  readonlyFields?: string[];
  /** Pre-filled values keyed by field ID */
  prefill?: Record<string, unknown>;
  /** Parent event id for protocol-standard kind 1 replies/comments */
  replyToEventId?: string;
  /** Parent author pubkey for protocol-standard kind 1 replies/comments */
  replyToPubkey?: string;
  /** Optional root event id when replying inside an existing thread */
  rootEventId?: string;
  /** Optional root author pubkey when replying inside an existing thread */
  rootPubkey?: string;
  /** Offer "Save draft": the form goes to the outbox (`@stufftr/local`), unsigned */
  drafts?: boolean;
  /** The draft being edited (`openDraft`): saving replaces it, publishing removes it */
  draftId?: string;
  /** Offer "Publish at": a timed post waits in the outbox */
  schedule?: boolean;
  /** Offer "Upload later, on wifi" in media fields: the post waits in the outbox */
  uploadLater?: boolean;
  /** Advanced mode: the manifest may publish any kind, a custom `d` on 30078 (#598) */
  advanced?: boolean;
  /** The private space to publish to (its id, '' for everyone); default the replied post's */
  space?: string;
  /** Called after successful publish */
  onPublished?: (events: SignedEvent[], dTag?: string) => void;
  /** The post waits in the outbox (photos to upload later, or a time to publish at) */
  onQueued?: (item: OutboxItem) => void;
  /** "Save draft" saved it */
  onDraftSaved?: (item: OutboxItem) => void;
  /**
   * Called on submit (before signing), without autoPublish. `detail` has the
   * form data and manifest for runBeforePublish (plugin publish hooks).
   */
  onSubmit?: (bundle: unknown, dTag?: string, detail?: NostrPostSubmitDetail) => void;
  /** Called on error */
  onError?: (error: Error) => void;
  /** Custom class name */
  className?: string;
  /** Dark mode */
  dark?: boolean;
}

/**
 * Composer component for creating Nostr posts
 *
 * React wrapper around <str-post-composer> web component
 */
export function NostrPostComposer({
  manifest,
  manifestRef,
  dTag,
  relays,
  autoPublish = true,
  excludeFields,
  readonlyFields,
  prefill,
  replyToEventId,
  replyToPubkey,
  rootEventId,
  rootPubkey,
  drafts = false,
  draftId,
  schedule = false,
  uploadLater = false,
  advanced = false,
  space,
  onPublished,
  onQueued,
  onDraftSaved,
  onSubmit,
  onError,
  className = '',
  dark,
}: NostrPostComposerProps) {
  const elementRef = useRef<NostrPostComposerElement>(null);

  // Build wrapper class for dark mode
  const wrapperClassName = dark ? 'dark' : '';

  // Set properties on the web component
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    if (manifest) {
      element.manifest = manifest;
    }
    element.manifestRef = manifestRef;
    element.dTag = dTag;
    if (relays) {
      element.relays = relays;
    }
    element.autoPublish = autoPublish;
    element.excludeFields = excludeFields;
    element.readonlyFields = readonlyFields;
    element.prefill = prefill;
    element.replyToEventId = replyToEventId;
    element.replyToPubkey = replyToPubkey;
    element.rootEventId = rootEventId;
    element.rootPubkey = rootPubkey;
    element.drafts = drafts;
    element.draftId = draftId;
    element.schedule = schedule;
    element.uploadLater = uploadLater;
    element.advanced = advanced;
    // Left out: the user's choice in the composer stays
    if (space !== undefined) element.space = space;
  }, [
    space,
    uploadLater,
    advanced,
    drafts,
    draftId,
    schedule,
    manifest,
    manifestRef,
    dTag,
    relays,
    autoPublish,
    excludeFields,
    readonlyFields,
    prefill,
    replyToEventId,
    replyToPubkey,
    rootEventId,
    rootPubkey,
  ]);

  // Attach event listeners
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const handlePublished = (e: Event) => {
      const customEvent = e as CustomEvent<
        SignedEvent[] | { events: SignedEvent[]; dTag?: string }
      >;
      const detail = customEvent.detail;
      if (Array.isArray(detail)) {
        onPublished?.(detail);
        return;
      }
      onPublished?.(detail.events, detail.dTag);
    };

    const handleSubmit = (e: Event) => {
      const { detail } = e as CustomEvent<NostrPostSubmitDetail>;
      onSubmit?.(detail.bundle, detail.dTag, detail);
    };

    const handleError = (e: Event) => {
      const customEvent = e as CustomEvent<{ message: string; error?: Error }>;
      const error = customEvent.detail.error || new Error(customEvent.detail.message);
      onError?.(error);
    };

    const handleQueued = (e: Event) => onQueued?.((e as CustomEvent<OutboxItem>).detail);
    const handleDraftSaved = (e: Event) => onDraftSaved?.((e as CustomEvent<OutboxItem>).detail);

    // Only listen to the full event names to avoid duplicates
    element.addEventListener('str-post-published', handlePublished);
    element.addEventListener('str-post-queued', handleQueued);
    element.addEventListener('str-post-draft-saved', handleDraftSaved);
    element.addEventListener('str-post-submit', handleSubmit);
    element.addEventListener('str-post-error', handleError);

    return () => {
      element.removeEventListener('str-post-published', handlePublished);
      element.removeEventListener('str-post-queued', handleQueued);
      element.removeEventListener('str-post-draft-saved', handleDraftSaved);
      element.removeEventListener('str-post-submit', handleSubmit);
      element.removeEventListener('str-post-error', handleError);
    };
  }, [onPublished, onQueued, onDraftSaved, onSubmit, onError]);

  return (
    <div className={wrapperClassName}>
      <str-post-composer ref={elementRef as React.RefObject<HTMLElement>} className={className} />
    </div>
  );
}
