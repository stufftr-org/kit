'use client';

import type { Envelope } from '@stufftr/manifest/envelope';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { manifestPostsFilter } from '@stufftr/posts';
import {
  NostrPostFeed,
  type NostrPostFeedRef,
  NostrPostOutbox,
  type OutboxItem,
  type SignedEvent,
  StrPost,
} from '@stufftr/react';
import type { StrPostForm } from '@stufftr/web/post';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerEntityManifests } from '../lib/entityManifests';
import { PreviewExisting } from './PreviewExisting';
import { type Picked, PreviewPick } from './PreviewPick';
import { styles } from './previewPaneStyles';
import { openDraftIn, type PreviewType, useExamples } from './previewPost';

/** The preview's reply context: empty, for the author to fill in (Q21 on #698) */
const EDITABLE_REPLY = { editable: true };

/** What the preview's post does (#560 step 6): compose a new one, edit or view one picked */
type Mode = 'new' | 'edit' | 'view';

const MODES = [
  { value: 'new', label: 'New post' },
  { value: 'edit', label: 'Editing' },
  { value: 'view', label: 'Viewing' },
];

interface PreviewPaneProps {
  /** The manifest as written: the preview's posts draw it (its parents resolved as it loads) */
  envelope: Envelope;
  /** Its post, parents merged: what the feed and the pickers read */
  manifest: NostrPostManifest;
  /** The published manifest's address, when it is published: a wiki type's pages link it */
  manifestRef?: string;
  /** A wiki type: entities are picked by their search, and have versions */
  wiki?: boolean;
  /** True while parent manifests referenced by `extends` are being fetched and merged */
  isResolvingParents?: boolean;
}

export const PreviewPane = ({
  envelope,
  manifest,
  manifestRef,
  wiki = false,
  isResolvingParents,
}: PreviewPaneProps) => {
  const [mode, setMode] = useState<Mode>('new');
  const [picked, setPicked] = useState<Picked>();
  const [currentPubkey, setCurrentPubkey] = useState<string>('');
  const composerRef = useRef<StrPostForm>(null);
  // The values typed, kept when the manifest is edited and drawn again
  const typed = useRef<Record<string, unknown>>({});
  const examples = useExamples();
  const type: PreviewType = useMemo(
    () => ({ manifest: envelope, ...(wiki && manifestRef ? { postType: manifestRef } : {}) }),
    [envelope, wiki, manifestRef]
  );
  const feedRef = useRef<NostrPostFeedRef>(null);
  const manifestKinds = getManifestAvailableKinds(manifest);
  // The feed asks for this manifest's posts (its label), not every event of its kinds (#668)
  const feedFilterKey = JSON.stringify(manifestPostsFilter(manifest));
  // Another post type: what was picked may not be of it
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the type's filter changes
  useEffect(() => setPicked(undefined), [feedFilterKey]);

  // Dynamically import web components and plugins (client-only, avoids SSR issues)
  useEffect(() => {
    void import('@stufftr/ui/web/segmented');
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

  // Edit a draft from the outbox in the preview (its own post type, if another)
  const editDraft = useCallback(async (item: OutboxItem) => {
    const composer = composerRef.current;
    if (!composer) return;
    await openDraftIn(composer, item);
    setMode('new');
    composer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // The signed-in account: the outbox and the feed are its own
  const reloadCurrentPubkey = useCallback(async () => {
    const { getPublicKey } = await import('@stufftr/signer');
    const pubkey = await getPublicKey().catch(() => undefined);
    if (pubkey) setCurrentPubkey(pubkey);
  }, []);

  useEffect(() => {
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

  // The values typed, kept when the manifest is drawn again
  const onStateChange = (e: CustomEvent) => {
    const data = (e.detail as { state: { post?: Record<string, unknown> } }).state.post;
    typed.current = { ...data };
  };

  // Published: the feed shows it
  const onPublished = () => void feedRef.current?.refresh?.();

  // A new version published from Editing: shown in Viewing
  const showPublished = (event: SignedEvent) => {
    setPicked((before) => ({ ...before, event, events: [event, ...(before?.events ?? [])] }));
    setMode('view');
  };

  // A wiki type's "+ New": the name searched for, composed as a new page
  const composeNew = (values: Record<string, unknown>) => {
    // What the post is drawn with from now on, also when this renders again
    typed.current = { ...values };
    if (composerRef.current) composerRef.current.values = typed.current;
    setMode('new');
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

      <str-segmented
        label="Preview"
        options={MODES}
        value={mode}
        onstr-segmented-change={(e: CustomEvent<{ value: string }>) =>
          setMode(MODES.find((m) => m.value === e.detail.value)?.value as Mode)
        }
      />

      {mode !== 'new' && (
        <div style={styles.divider}>
          <PreviewPick
            manifest={manifest}
            wiki={wiki}
            picked={picked}
            onPick={setPicked}
            onNew={composeNew}
          />
          <PreviewExisting
            type={type}
            mode={mode}
            picked={picked}
            onEditFrom={(event) => {
              setPicked((before) => (before ? { ...before, event } : { event }));
              setMode('edit');
            }}
            onPublished={showPublished}
          />
        </div>
      )}

      {/* Kept in the page while another mode shows, so the form keeps its values */}
      <div hidden={mode !== 'new'}>
        <div className="composer-scroll">
          {examples && (
            <StrPost
              ref={composerRef}
              mode="compose"
              {...type}
              values={typed.current}
              onStateChange={onStateChange}
              onPublished={onPublished}
              drafts
              schedule
              uploadLater
              replyTo={EDITABLE_REPLY}
            />
          )}
        </div>

        <div style={styles.divider}>
          <NostrPostOutbox pubkey={currentPubkey || undefined} onEdit={(i) => void editDraft(i)} />
        </div>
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
    </div>
  );
};
