/**
 * @stufftr/react - NostrPostFeed component
 *
 * React wrapper around the <str-post-feed> web component, which loads when a feed is first used:
 * properties set before are kept, `refresh` is there once it has loaded
 */

import type { FetchFilter, PeopleSource } from '@stufftr/signer';
import type { SignedEvent } from '@stufftr/web';
import { forwardRef, useEffect, useRef } from 'react';
import { withRegistry } from './registry';

const loadFeed = withRegistry(() => import('@stufftr/web/feed'));

// Extend HTMLElement for the web component
interface NostrPostFeedElement extends HTMLElement {
  ids?: string[];
  authors?: PeopleSource;
  kinds?: number[];
  since?: number;
  until?: number;
  search?: string;
  limit?: number;
  relays?: string[];
  filterTags?: string;
  tagFilters?: Record<string, string[]>;
  excludeFields?: string[];
  filters?: FetchFilter[];
  manifest?: import('@stufftr/manifest/types').NostrPostManifest;
  envelope?: import('@stufftr/manifest/envelope').Envelope;
  /** The post type its posts are shown with, by address or registered id (e.g. `MANIFEST_LISTING_ID`) */
  manifestRef?: string;
  commentManifest?:
    | import('@stufftr/manifest/types').NostrPostManifest
    | import('@stufftr/manifest/envelope').Envelope;
  showKind?: boolean;
  showTags?: boolean;
  commentsEnabled?: boolean;
  reactionsEnabled?: boolean;
  reactionOptions?: string[];
  editable?: boolean;
  hideMenu?: boolean;
  menuMessages?: Partial<import('@stufftr/web').PostMenuMessages>;
  layout?: import('@stufftr/web').FeedLayout;
  trustedEditors?: string[];
  messages?: Partial<import('@stufftr/web').FeedMessages>;
  refresh?: () => Promise<void>;
}

// Declare the custom element for TypeScript/JSX
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'str-post-feed': React.DetailedHTMLProps<
        React.HTMLAttributes<NostrPostFeedElement>,
        NostrPostFeedElement
      > & {
        ids?: string;
        authors?: string;
        kinds?: string;
        since?: string;
        until?: string;
        search?: string;
        limit?: string;
        relays?: string;
        'filter-tags'?: string;
        'exclude-fields'?: string;
        'show-kind'?: boolean;
        'show-tags'?: boolean;
      };
    }
  }
}

export interface NostrPostFeedProps {
  /** Filter by event ids */
  ids?: string[];
  /** Filter by authors: pubkeys, or addresses of lists of people (`30000:…`) */
  authors?: PeopleSource;
  /** Filter by kinds */
  kinds?: number[];
  /** Fetch events created at or after this unix timestamp */
  since?: number;
  /** Fetch events created at or before this unix timestamp */
  until?: number;
  /** Full-text search query (relay-dependent, NIP-50) */
  search?: string;
  /** Max events to fetch */
  limit?: number;
  /** Relay URLs to read from. Default: the authors' NIP-65 relays (up to 10 authors) plus defaults */
  relays?: string[];
  /** Comma-separated tag filters, e.g. "#i:osm:node:123,#g:u09tvw" */
  filterTags?: string;
  /** Tag filters object, e.g. { '#i': ['osm:node:123'] } */
  tagFilters?: Record<string, string[]>;
  /** Advanced: multiple REQ filter objects sent in a single subscription */
  filters?: FetchFilter[];
  /** Manifest for plugin-aware rendering */
  manifest?: import('@stufftr/manifest/types').NostrPostManifest;
  /** A post type as written (an envelope): drawn for the posts that name it; `manifestRef` wins */
  envelope?: import('@stufftr/manifest/envelope').Envelope;
  /** The post type its posts are shown with, by address or registered id (e.g. `MANIFEST_LISTING_ID`) */
  manifestRef?: string;
  /** The reply box's post type: an envelope is drawn as written, a flat manifest by its id */
  commentManifest?:
    | import('@stufftr/manifest/types').NostrPostManifest
    | import('@stufftr/manifest/envelope').Envelope;
  /** Show each post's collapsed "All data" section (kind, author, ID, time, all tags, content) */
  showKind?: boolean;
  /** Same as showKind */
  showTags?: boolean;
  /** Enable standard kind 1 comments in the feed */
  commentsEnabled?: boolean;
  /** Enable standard kind 7 reactions in the feed */
  reactionsEnabled?: boolean;
  /** Reaction button options shown in the feed */
  reactionOptions?: string[];
  /** Show Edit button on addressable events (30000-39999) */
  editable?: boolean;
  /** Posts without their "⋯" menu (copy npub, naddr/nevent, JSON; raw data) */
  hideMenu?: boolean;
  /** Overrides of the posts' "⋯" menu text (e.g. translations) */
  menuMessages?: Partial<import('@stufftr/web').PostMenuMessages>;
  /** How the posts are laid out (e.g. @stufftr/calendar's agenda); default one under another */
  layout?: import('@stufftr/web').FeedLayout;
  /** Whose update comments apply besides each post's author and named editors */
  trustedEditors?: string[];
  /** Overrides of the feed's text (e.g. translations) */
  messages?: Partial<import('@stufftr/web').FeedMessages>;
  /** Called when the user clicks Edit on an addressable event */
  onEditRequest?: (event: import('@stufftr/web').SignedEvent, dTag: string | undefined) => void;
  /** Custom class name */
  className?: string;
  /** Dark mode */
  dark?: boolean;
  /** Field IDs to exclude from rendered posts */
  excludeFields?: string[];
}

/**
 * Ref type for NostrPostFeed component
 * Exposes the refresh method from the underlying web component
 */
export type NostrPostFeedRef = NostrPostFeedElement;

/**
 * Display a feed of Nostr events
 *
 * React wrapper around <str-post-feed> web component
 */
export const NostrPostFeed = forwardRef<NostrPostFeedElement, NostrPostFeedProps>(
  function NostrPostFeed(props, forwardedRef) {
    const {
      ids,
      authors,
      kinds = [1],
      since,
      until,
      search,
      limit = 20,
      layout,
      trustedEditors,
      messages,
      relays,
      filterTags,
      tagFilters,
      excludeFields,
      filters,
      manifest,
      envelope,
      manifestRef,
      commentManifest,
      showKind = false,
      showTags = false,
      commentsEnabled = true,
      reactionsEnabled = true,
      reactionOptions,
      editable = false,
      hideMenu = false,
      menuMessages,
      onEditRequest,
      className = '',
      dark,
    } = props;

    useEffect(() => {
      void loadFeed();
    }, []);

    // Build wrapper class for dark mode
    const wrapperClassName = dark ? 'dark' : '';

    // Ref callback to set all properties before connection
    const setElementRef = (element: NostrPostFeedElement | null) => {
      if (!element) return;
      if (forwardedRef) {
        if (typeof forwardedRef === 'function') {
          forwardedRef(element);
        } else {
          forwardedRef.current = element;
        }
      }
      // Set all properties at once
      element.ids = ids;
      element.authors = authors;
      element.kinds = kinds;
      element.since = since;
      element.until = until;
      element.search = search;
      element.limit = limit;
      element.relays = relays;
      element.tagFilters = tagFilters;
      element.filters = filters;
      element.manifest = manifest;
      element.envelope = envelope;
      element.manifestRef = manifestRef;
      element.commentManifest = commentManifest;
      element.excludeFields = excludeFields;
      element.showKind = showKind;
      element.showTags = showTags;
      element.commentsEnabled = commentsEnabled;
      element.reactionsEnabled = reactionsEnabled;
      element.reactionOptions = reactionOptions;
      element.editable = editable;
      element.hideMenu = hideMenu;
      element.menuMessages = menuMessages;
      element.layout = layout;
      element.trustedEditors = trustedEditors;
      element.messages = messages;
    };

    // Attach edit-request listener via ref
    const feedElementRef = (element: NostrPostFeedElement | null) => {
      setElementRef(element);
    };

    // Stable wrapper ref used by useEffect below
    const wrapperElementRef = useRef<HTMLDivElement | null>(null);
    const wrapperRef = (wrapper: HTMLDivElement | null) => {
      wrapperElementRef.current = wrapper;
    };

    // Attach / re-attach the edit-request listener whenever onEditRequest changes.
    // The cleanup function removes the previous listener to prevent duplicates.
    useEffect(() => {
      const wrapper = wrapperElementRef.current;
      if (!wrapper || !onEditRequest) return;
      const handler = (e: Event) => {
        // Prevent the view's default inline-composer from opening
        e.preventDefault();
        const detail = (e as CustomEvent<{ event: SignedEvent; dTag?: string }>).detail;
        onEditRequest(detail.event, detail.dTag);
      };
      wrapper.addEventListener('str-post-edit-request', handler);
      return () => {
        wrapper.removeEventListener('str-post-edit-request', handler);
      };
    }, [onEditRequest]);

    return (
      <div className={wrapperClassName} ref={onEditRequest ? wrapperRef : undefined}>
        <str-post-feed
          ref={feedElementRef}
          className={className}
          filter-tags={filterTags}
          show-kind={showKind}
          show-tags={showTags}
        />
      </div>
    );
  }
);
