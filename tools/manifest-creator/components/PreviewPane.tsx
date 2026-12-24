'use client';

import type { Envelope } from '@stufftr/manifest/envelope';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  NostrPostFeed,
  type NostrPostFeedRef,
  NostrPostOutbox,
  type OutboxItem,
  StrDashboard,
  StrPost,
} from '@stufftr/react';
import type { RenderMode } from '@stufftr/render/components';
import type { StrPost as StrPostElement } from '@stufftr/web/post';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerEntityManifests } from '../lib/entityManifests';
import { styles } from './previewPaneStyles';
import { openDraftIn, type PreviewType, useExamples } from './previewPost';

/** The preview's reply context: empty, for the author to fill in (Q21 on #698) */
const EDITABLE_REPLY = { editable: true };

/**
 * The preview post's mode (Q40.3 on #560): the one control only sets it, and the values typed stay,
 * so a post type is tried as new, edited and shown. Existing posts are edited from the feed below.
 */
const MODES: { value: RenderMode; label: string }[] = [
  { value: 'compose', label: 'New post' },
  { value: 'edit', label: 'Editing' },
  { value: 'view', label: 'Viewing' },
];

interface PreviewPaneProps {
  /** The manifest as written: the preview's posts draw it (its parents resolved as it loads) */
  envelope: Envelope;
  /** Its post, parents merged: what the feed reads; none for a dashboard (Q40.2 on #560) */
  manifest?: NostrPostManifest;
  /** The published manifest's address, when it is published: a wiki type's pages link it */
  manifestRef?: string;
  /** True while parent manifests referenced by `extends` are being fetched and merged */
  isResolvingParents?: boolean;
}

export const PreviewPane = ({
  envelope,
  manifest,
  manifestRef,
  isResolvingParents,
}: PreviewPaneProps) => {
  const [mode, setMode] = useState<RenderMode>('compose');
  const [currentPubkey, setCurrentPubkey] = useState<string>('');
  const composerRef = useRef<StrPostElement>(null);
  // The values typed, kept when the manifest is edited and drawn again
  const typed = useRef<Record<string, unknown>>({});
  const examples = useExamples();
  const type: PreviewType = useMemo(
    () => ({ manifest: envelope, ...(manifestRef ? { postType: manifestRef } : {}) }),
    [envelope, manifestRef]
  );
  const feedRef = useRef<NostrPostFeedRef>(null);
  // Another manifest: the values typed for the one before don't carry over (#705 review)
  const typedFor = useRef(envelope.id);
  if (typedFor.current !== envelope.id) {
    typedFor.current = envelope.id;
    typed.current = {};
  }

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
    if (manifest) void registerEntityManifests(manifest);
  }, [manifest]);

  // Edit a draft from the outbox in the preview (its own post type, if another)
  const editDraft = useCallback(async (item: OutboxItem) => {
    const composer = composerRef.current;
    if (!composer) return;
    await openDraftIn(composer, item);
    setMode('compose');
    composer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // The signed-in account: the outbox and the feed are its own. Only the button asks the
  // signer; opening asks none (review 6471350205)
  const reloadCurrentPubkey = useCallback(async () => {
    const { getPublicKey } = await import('@stufftr/signer');
    const pubkey = await getPublicKey().catch(() => undefined);
    if (pubkey) setCurrentPubkey(pubkey);
  }, []);

  // As far as known, and as any signer's sign-ins, outs and switches change it
  useEffect(() => {
    let unfollow = () => {};
    let left = false;
    void import('@stufftr/signer').then(({ knownPublicKey, onKnownPublicKeyChange }) => {
      if (left) return;
      setCurrentPubkey(knownPublicKey() ?? '');
      unfollow = onKnownPublicKeyChange((pubkey) => setCurrentPubkey(pubkey ?? ''));
    });
    return () => {
      left = true;
      unfollow();
    };
  }, []);

  // The values typed, kept when the manifest is drawn again
  // Only the post's own: a post or page drawn inside it fires the event too (#705 review)
  const onStateChange = (e: CustomEvent) => {
    const from = e.composedPath()[0] as Node | undefined;
    const { scope, state } = e.detail as {
      scope?: string;
      state: { post?: Record<string, unknown> };
    };
    if (scope !== '' || from?.getRootNode() !== composerRef.current?.shadowRoot) return;
    typed.current = { ...state.post };
  };

  // Published: the feed shows it
  const onPublished = () => void feedRef.current?.refresh?.();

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

      {!manifest ? (
        // A dashboard isn't a post type: it is drawn as written (Q40.2 on #560)
        <StrDashboard anchors={false} manifest={envelope} />
      ) : (
        <>
          <str-segmented
            label="Preview"
            options={MODES}
            value={mode}
            onstr-segmented-change={(e: CustomEvent<{ value: string }>) =>
              setMode(MODES.find((m) => m.value === e.detail.value)?.value ?? 'compose')
            }
          />
          <div className="composer-scroll">
            {examples && (
              <StrPost
                ref={composerRef}
                mode={mode}
                {...type}
                values={typed.current}
                onStateChange={onStateChange}
                onPublished={onPublished}
                drafts
                schedule
                uploadLater
                // No `standards`: the preview is where posts are written, and what leaves the NIPs is
                // the post type's to fix, shown in the form above while it's made (#691)
                replyTo={EDITABLE_REPLY}
              />
            )}
          </div>
          <div style={styles.divider}>
            <NostrPostOutbox
              pubkey={currentPubkey || undefined}
              onEdit={(i) => void editDraft(i)}
            />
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
                kinds={getManifestAvailableKinds(manifest)}
                limit={20}
                manifest={manifest}
                envelope={envelope}
                commentsEnabled
                reactionsEnabled
                showKind
                showTags
                editable
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};
