'use client';

import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { prepareFormData } from '@stufftr/plugins/attached';
import { getField } from '@stufftr/plugins/fields';
import { manifestPostsFilter } from '@stufftr/posts';
import {
  NostrPostFeed,
  type NostrPostFeedRef,
  NostrPostOutbox,
  type OutboxItem,
  openDraft,
  type SignedEvent,
} from '@stufftr/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { registerEntityManifests } from '../lib/entityManifests';
import { cacheEvents, loadCachedEvents } from './previewPaneHelpers';
import { styles } from './previewPaneStyles';

interface NostrPostComposerElement extends HTMLElement {
  manifest: NostrPostManifest;
  manifestRef?: string;
  pubkey?: string;
  prefill?: Record<string, unknown>;
  dTag?: string;
  draftId?: string;
}

interface PreviewPaneProps {
  manifest: NostrPostManifest;
  /** Optional `a` tag value referencing a manifest on Nostr */
  manifestRef?: string;
  /** True while parent manifests referenced by `extends` are being fetched and merged */
  isResolvingParents?: boolean;
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export const PreviewPane = ({ manifest, manifestRef, isResolvingParents }: PreviewPaneProps) => {
  const [activeTab, setActiveTab] = useState<'preview' | 'events'>('preview');
  const [publishedEvents, setPublishedEvents] = useState<SignedEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [currentPubkey, setCurrentPubkey] = useState<string>('');
  const [liveEventJson, setLiveEventJson] = useState<string>('');
  const [previewValidationErrors, setPreviewValidationErrors] = useState<string[]>([]);
  const composerRef = useRef<NostrPostComposerElement>(null);
  const feedRef = useRef<NostrPostFeedRef>(null);
  const manifestKinds = getManifestAvailableKinds(manifest);
  // The feed asks for this manifest's posts (its label), not every event of its kinds (#668)
  const feedFilterKey = JSON.stringify(manifestPostsFilter(manifest));

  // Dynamically import web components and plugins (client-only, avoids SSR issues)
  useEffect(() => {
    // Every composer, also the "Add" dialogs of page sections, offers the outbox
    void import('@stufftr/web').then(({ setComposerDefaults }) =>
      setComposerDefaults({ drafts: true, schedule: true, uploadLater: true })
    );
    import('@stufftr/plugin-identifier/web');
    import('@stufftr/plugin-stars/web');
    import('@stufftr/plugin-geo/web');
    import('@stufftr/plugin-media/web');
    import('@stufftr/plugin-reference/web');
    import('@stufftr/plugin-markdown/web');
    import('@stufftr/plugin-group/web');
    import('@stufftr/plugin-hashtag/web');
    import('@stufftr/plugin-venue/web');
    // RSVP, Add to calendar and .ics on calendar events
    import('@stufftr/calendar/web');
    // The article view (kind view of 30023)
    import('@stufftr/article/web');
    import('@stufftr/plugin-wiki-entity/web');
    // The other built-in fields as stubs: they load when a previewed manifest uses them
    import('@stufftr/list/stub');
    import('@stufftr/plugin-date/stub');
    import('@stufftr/plugin-links/stub');
    import('@stufftr/plugin-payment/stub');
    import('@stufftr/plugin-profile/stub');
    import('@stufftr/plugin-qr/stub');
  }, []);

  // Let entity pickers ("+ Create") open a composer for the referenced entity manifest
  useEffect(() => {
    void registerEntityManifests(manifest);
  }, [manifest]);

  // Edit a draft from the outbox in the composer (its own manifest, if another)
  const editDraft = useCallback(async (item: OutboxItem) => {
    const composer = composerRef.current;
    if (!composer) return;
    Object.assign(composer, await openDraft(item));
    setActiveTab('preview');
    composer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const reloadCurrentPubkey = useCallback(async () => {
    try {
      const { getPublicKey, fetchEvents, fetchUserRelays } = await import('@stufftr/signer');
      let pubkey: string | undefined;
      try {
        pubkey = await getPublicKey();
      } catch {
        return;
      }
      if (!pubkey) return;

      setCurrentPubkey(pubkey);
      setIsLoadingEvents(true);

      const relays = await fetchUserRelays(pubkey);
      const filter = { ...JSON.parse(feedFilterKey), authors: [pubkey], limit: 20 };
      const events = await fetchEvents(filter, relays);
      // Also none: the cached events may be another manifest's
      setPublishedEvents(events);
      cacheEvents(events);
    } catch (err) {
      console.warn('Failed to reload signer/feed:', err);
    } finally {
      setIsLoadingEvents(false);
    }
  }, [feedFilterKey]);

  // Load events: show cache immediately, then fetch from relays
  useEffect(() => {
    const cached = loadCachedEvents();
    if (cached.length > 0) setPublishedEvents(cached);

    void reloadCurrentPubkey();
  }, [reloadCurrentPubkey]);

  // Reload when the user signs in or out via the nostr-shard-signer widget
  useEffect(() => {
    const onAuth = (e: WindowEventMap['nostr-bridge:auth']) => {
      // Another account (or none): the signer's pubkey is asked again
      void import('@stufftr/signer').then(({ clearPublicKeyCache }) => clearPublicKeyCache());
      if (e.detail.loggedIn) void reloadCurrentPubkey();
      else setCurrentPubkey('');
    };
    window.addEventListener('nostr-bridge:auth', onAuth);
    return () => window.removeEventListener('nostr-bridge:auth', onAuth);
  }, [reloadCurrentPubkey]);

  useEffect(() => {
    cacheEvents(publishedEvents);
  }, [publishedEvents]);

  // Listen to form changes on the composer for live event preview
  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;

    const handleFormChange = (e: Event) => {
      const { formData: data } = (e as CustomEvent).detail;
      if (!data || Object.keys(data).length === 0) {
        setLiveEventJson('');
        setPreviewValidationErrors([]);
        return;
      }

      const enrichedData = prepareFormData(manifest, data);

      const previewManifest: NostrPostManifest = {
        ...manifest,
        fields: manifest.fields.map((field) => ({ ...field, required: false })),
      };

      const result = coordinateEvents(previewManifest, enrichedData, {
        pubkey: '<pubkey>',
        createdAt: Math.floor(Date.now() / 1000),
        manifestRef,
        tagSerializer: (value, field) => {
          const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
          return plugin?.serializeValue?.(value, field);
        },
        extraTagsFn: (value, field) => {
          const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
          return plugin?.extraTags?.(value, field);
        },
      });

      if (result.success) {
        const previewEvents = result.data.events as SignedEvent[];
        setLiveEventJson(JSON.stringify(previewEvents, null, 2));
        setPreviewValidationErrors([]);
        return;
      }

      const uniqueErrors = Array.from(
        new Set(result.error.map((error) => `${error.field}: ${error.message}`))
      );
      setPreviewValidationErrors(uniqueErrors);
    };

    composer.addEventListener('str-post-form-change', handleFormChange);
    return () => composer.removeEventListener('str-post-form-change', handleFormChange);
  }, [manifest, manifestRef]);

  const handlePublished = useCallback((eventDetail: unknown) => {
    let events: SignedEvent[] = [];
    if (Array.isArray(eventDetail)) {
      events = eventDetail;
    } else if (
      eventDetail &&
      typeof eventDetail === 'object' &&
      'events' in eventDetail &&
      Array.isArray((eventDetail as { events: unknown }).events)
    ) {
      events = (eventDetail as { events: SignedEvent[] }).events;
    } else {
      console.error('Unexpected event detail format:', eventDetail);
      return;
    }
    setPublishedEvents((prev) => [...events, ...prev]);
    void feedRef.current?.refresh?.();
  }, []);

  // Sync manifest to composer element
  useEffect(() => {
    if (composerRef.current) {
      composerRef.current.manifest = manifest;
      composerRef.current.manifestRef = manifestRef;
    }
  }, [manifest, manifestRef]);

  // The signed-in user, so the composer and its inputs (e.g. lists) don't ask the signer again
  useEffect(() => {
    if (composerRef.current) composerRef.current.pubkey = currentPubkey || undefined;
  }, [currentPubkey]);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    const handle = (e: Event) => handlePublished((e as CustomEvent).detail);
    composer.addEventListener('str-post-published', handle);
    return () => composer.removeEventListener('str-post-published', handle);
  }, [handlePublished]);

  const clearEvents = () => {
    setPublishedEvents([]);
    cacheEvents([]);
  };

  return (
    <div style={styles.panel}>
      <div style={styles.panelHeader}>
        <h2 style={styles.panelTitle}>Preview</h2>
        <p style={styles.subtitle}>Test your manifest in real-time</p>
      </div>

      {isResolvingParents && (
        <div
          style={{
            padding: '0.5rem 0.75rem',
            marginBottom: '1rem',
            borderRadius: 'var(--str-radius-sm)',
            background: 'var(--str-color-primary-container)',
            color: 'var(--str-color-primary)',
            fontSize: 'var(--str-text-md)',
          }}
        >
          Fetching parent manifests…
        </div>
      )}

      <div style={styles.tabs}>
        <button
          type="button"
          style={activeTab === 'preview' ? styles.activeTab : styles.tab}
          onClick={() => setActiveTab('preview')}
        >
          Live Preview
        </button>
        <button
          type="button"
          style={activeTab === 'events' ? styles.activeTab : styles.tab}
          onClick={() => setActiveTab('events')}
        >
          Event JSON
        </button>
      </div>

      {/*
        Composer is ALWAYS rendered but hidden when not on the preview tab.
        This preserves its internal state (form values) across tab switches.
      */}
      <div style={activeTab !== 'preview' ? styles.hidden : undefined}>
        <div className="composer-scroll">
          <h3 style={styles.feedHeader}>Composer</h3>
          <str-post-composer
            key={manifest.id}
            ref={composerRef}
            auto-publish
            drafts
            schedule
            upload-later
            show-reply-target
            editable-reply-target
          />
        </div>

        <div style={styles.divider}>
          <NostrPostOutbox pubkey={currentPubkey || undefined} onEdit={(i) => void editDraft(i)} />
        </div>

        {!liveEventJson && previewValidationErrors.length > 0 && (
          <div
            style={{
              marginTop: '2rem',
              marginBottom: '2rem',
              padding: '1rem',
              background: 'var(--str-color-warning-container)',
              borderRadius: 'var(--str-radius-sm)',
              border: '1px solid color-mix(in srgb, var(--str-color-warning) 40%, transparent)',
            }}
          >
            <p style={styles.eventPreviewLabel}>Preview pending. Fix these fields:</p>
            <ul style={{ margin: '0.5rem 0 0 1.25rem', color: 'var(--str-color-warning)' }}>
              {previewValidationErrors.slice(0, 6).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        <div style={styles.divider}>
          <div style={styles.headerRow}>
            <h3 style={styles.feedHeader}>Feed (Published events)</h3>
          </div>
          {!currentPubkey ? (
            <div style={styles.emptyState}>
              <p>Connect a signer to load your feed and enable comments/reactions.</p>
              <button
                type="button"
                onClick={() => void reloadCurrentPubkey()}
                style={{
                  marginTop: '0.75rem',
                  padding: '0.5rem 1.25rem',
                  background: 'var(--str-color-primary)',
                  color: 'var(--str-color-on-primary)',
                  border: 'none',
                  borderRadius: 'var(--str-radius-sm)',
                  fontSize: 'var(--str-text-md)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Retry signer
              </button>
            </div>
          ) : isLoadingEvents ? (
            <div style={styles.emptyState}>
              <p>Loading events from relays...</p>
            </div>
          ) : (
            <NostrPostFeed
              ref={feedRef}
              authors={[currentPubkey]}
              kinds={manifestKinds}
              limit={20}
              manifest={manifest}
              commentsEnabled
              reactionsEnabled
              showKind
              showTags
              editable
            />
          )}
        </div>
      </div>

      {activeTab === 'events' && (
        <div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={styles.headerRow}>
              <h3 style={{ ...styles.feedHeader, marginBottom: '0.25rem' }}>Live Event Preview</h3>
            </div>
            <p style={styles.eventPreviewLabel}>
              Updates as you type in the composer — shows what the unsigned event will look like
            </p>
            {liveEventJson ? (
              <pre style={styles.codeBlock}>{liveEventJson}</pre>
            ) : (
              <div style={styles.emptyState}>
                <p>
                  {previewValidationErrors.length > 0
                    ? 'Preview is waiting for valid values in required fields'
                    : 'Start typing in the composer to see a live event preview'}
                </p>
              </div>
            )}

            {!liveEventJson && previewValidationErrors.length > 0 && (
              <pre style={styles.codeBlock}>{JSON.stringify(previewValidationErrors, null, 2)}</pre>
            )}
          </div>

          {publishedEvents.length > 0 && (
            <div>
              <div style={styles.headerRow}>
                <h3 style={styles.feedHeader}>Published Events ({publishedEvents.length})</h3>
                <button
                  type="button"
                  className="str-button str-text str-small"
                  onClick={clearEvents}
                >
                  Clear all
                </button>
              </div>
              <pre style={styles.codeBlock}>{JSON.stringify(publishedEvents, null, 2)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
