'use client';

import type { Envelope } from '@stufftr/manifest/envelope';
import { envelopeToEvent, eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { buildManifestATag, manifestDeleteEvent, NIP78_KIND } from '@stufftr/manifest/nip78';
import { NostrPostFeed } from '@stufftr/react';
import { catalogVersions, recordComponentVersions } from '@stufftr/render/componentVersions';
import { type OutdatedComponent, unchangedOutdated } from '@stufftr/render/outdatedComponents';
import { registeredCatalog } from '@stufftr/render/registry';
import type { SignedEvent } from '@stufftr/web';
import { useCallback, useEffect, useState } from 'react';
import { creatorMessages } from '../lib/creatorMessages';
import { useDefined } from '../lib/useDefined';
import { styles } from './ManifestNostrPanelStyles';

const loadConfirmDialog = () => import('@stufftr/ui/web/confirm-dialog');

interface ManifestNostrPanelProps {
  /** The manifest as written (undefined while the editor can't read it) */
  manifest?: Envelope;
  /** The manifest as opened: publishing asks while components changed since are unchanged */
  opened?: Envelope;
  /** It has a fatal issue: it can't be published */
  blocked?: boolean;
  /** Opens a published manifest in the editor, with its `a` tag ref */
  onOpen: (manifest: Envelope, ref: string) => void;
  /** Called when a manifest is published, providing its `a` tag ref */
  onManifestRef?: (ref: string | undefined) => void;
}

type StatusMessage = { type: 'success' | 'error'; text: string } | null;
type PanelTab = 'publish' | 'my' | 'browse';
const PANEL_TABS: readonly PanelTab[] = ['publish', 'my', 'browse'];
const TAB_LABELS: Record<PanelTab, string> = {
  publish: 'Publish',
  my: 'My Manifests',
  browse: 'Browse All',
};

/** The manifest as published: the versions of the components it uses above 1 (ADR-0024) */
const published = (manifest: Envelope): Envelope =>
  recordComponentVersions(manifest, catalogVersions(registeredCatalog()));

/**
 * The components changed since `opened` was written whose elements are unchanged in `manifest`
 * (Q32 on #698): publishing stamps their current versions only after the author confirms
 */
const outdatedOf = (opened: Envelope | undefined, manifest: Envelope): OutdatedComponent[] =>
  opened ? unchangedOutdated(opened, manifest, catalogVersions(registeredCatalog())) : [];

const StatusBanner = ({ status }: { status: StatusMessage }) => {
  if (!status) return null;
  return (
    <div style={status.type === 'success' ? styles.statusSuccess : styles.statusError}>
      {status.text}
    </div>
  );
};

interface PublishTabProps {
  currentPubkey?: string;
  isPublishing: boolean;
  manifest?: Envelope;
  blocked?: boolean;
  onDelete: () => void;
  onPublish: () => void;
  status: StatusMessage;
}

const PublishTab = ({
  currentPubkey,
  isPublishing,
  manifest,
  blocked,
  onDelete,
  onPublish,
  status,
}: PublishTabProps) => (
  <div>
    <p
      style={{
        fontSize: 'var(--str-text-md)',
        color: 'var(--str-color-on-surface-variant)',
        margin: '0 0 1rem 0',
      }}
    >
      Publish the current manifest to Nostr relays as a kind {NIP78_KIND} event. Anyone can discover
      and use it.
    </p>
    <div style={styles.buttonGroup}>
      <button
        type="button"
        className="str-button str-filled"
        onClick={onPublish}
        disabled={isPublishing || !manifest || blocked}
      >
        {isPublishing ? 'Publishing...' : '🚀 Publish Manifest'}
      </button>
      <button
        type="button"
        className="str-button str-text str-small str-danger"
        onClick={onDelete}
        disabled={isPublishing || !manifest}
      >
        🗑️ Delete from Relays
      </button>
    </div>
    <StatusBanner status={status} />
    <details style={{ marginTop: '1rem' }}>
      <summary
        style={{
          cursor: 'pointer',
          fontSize: 'var(--str-text-md)',
          color: 'var(--str-color-on-surface-variant)',
        }}
      >
        Preview NIP-78 Event
      </summary>
      <pre
        style={{
          background: 'var(--str-color-inverse-surface)',
          color: 'var(--str-color-on-surface-variant)',
          padding: '0.75rem',
          borderRadius: 'var(--str-radius-sm)',
          fontFamily: 'var(--str-font-family-mono)',
          fontSize: 'var(--str-text-sm)',
          marginTop: '0.5rem',
          overflowX: 'auto',
          maxHeight: '300px',
          overflowY: 'auto',
        }}
      >
        {JSON.stringify(
          // Fixed created_at: a live timestamp differs between server render and hydration
          {
            ...(manifest ? envelopeToEvent(published(manifest), currentPubkey || '<pubkey>') : {}),
            created_at: '<publish time>',
          },
          null,
          2
        )}
      </pre>
    </details>
  </div>
);

interface ManifestFeedTabProps {
  description: string;
  authors?: string[];
  editable?: boolean;
  onEditRequest: (event: SignedEvent) => void;
}

/**
 * Uses <NostrPostFeed> to show published manifests. The feed deduplicates
 * stale addressable events (same pubkey + d-tag) automatically via core's
 * filterLatestAddressableEvents used inside buildThreads.
 */
const ManifestFeedTab = ({
  description,
  authors,
  editable,
  onEditRequest,
}: ManifestFeedTabProps) => (
  <div>
    <p
      style={{
        fontSize: 'var(--str-text-md)',
        color: 'var(--str-color-on-surface-variant)',
        margin: '0 0 0.75rem 0',
      }}
    >
      {description}
    </p>
    <NostrPostFeed
      authors={authors}
      kinds={[NIP78_KIND]}
      filterTags="#t:stufftr,#t:nostr-post"
      limit={50}
      commentsEnabled={false}
      reactionsEnabled={false}
      editable={editable}
      onEditRequest={(event) => onEditRequest(event)}
    />
  </div>
);

export function ManifestNostrPanel({
  manifest,
  opened,
  blocked,
  onOpen,
  onManifestRef,
}: ManifestNostrPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('publish');
  const [status, setStatus] = useState<StatusMessage>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [currentPubkey, setCurrentPubkey] = useState<string | undefined>();
  /** Asking before the manifest is deleted */
  const [askingDelete, setAskingDelete] = useState(false);
  /** Asking before publishing components changed since the manifest was written */
  const [askingOutdated, setAskingOutdated] = useState<OutdatedComponent[]>([]);
  const dialogDefined = useDefined(loadConfirmDialog);

  useEffect(() => {
    void import('@stufftr/ui/web/tabs');
    const getPubkey = async () => {
      try {
        const { getPublicKey } = await import('@stufftr/signer');
        setCurrentPubkey(await getPublicKey());
      } catch {
        setCurrentPubkey(undefined);
      }
    };
    getPubkey();
    // Bridge loads after hydration, so listen for its window event rather than NostrBridge
    const onAuth = (e: WindowEventMap['nostr-bridge:auth']) =>
      setCurrentPubkey(e.detail.pubkey ?? undefined);
    window.addEventListener('nostr-bridge:auth', onAuth);
    return () => window.removeEventListener('nostr-bridge:auth', onAuth);
  }, []);

  const showStatus = useCallback((type: 'success' | 'error', text: string) => {
    setStatus({ type, text });
    setTimeout(() => setStatus(null), 5000);
  }, []);

  const handleEditRequest = useCallback(
    (event: SignedEvent) => {
      const stored = eventToEnvelope(event);
      const dTag = event.tags.find((t) => t[0] === 'd')?.[1];
      if (!stored || !dTag) {
        showStatus('error', 'Not a manifest this version reads');
        return;
      }
      onOpen(stored, `${NIP78_KIND}:${event.pubkey}:${dTag}`);
      setActiveTab('publish');
      showStatus('success', `Loaded "${String(stored.metadata?.name ?? stored.id)}"`);
    },
    [onOpen, showStatus]
  );

  const publishManifest = useCallback(async () => {
    setAskingOutdated([]);
    if (!manifest) return;
    setIsPublishing(true);
    setStatus(null);
    try {
      const { signAndPublish, getPublicKey } = await import('@stufftr/signer');
      const pubkey = await getPublicKey();
      setCurrentPubkey(pubkey);
      const event = envelopeToEvent(published(manifest), pubkey);
      const { publishResults } = await signAndPublish(event);
      if (publishResults.success > 0) {
        onManifestRef?.(buildManifestATag(pubkey, manifest.id));
        showStatus('success', `Published to ${publishResults.success} relay(s)!`);
      } else {
        showStatus(
          'error',
          `Failed: ${publishResults.results
            .map((r) => r.error)
            .filter(Boolean)
            .join(', ')}`
        );
      }
    } catch (err) {
      showStatus('error', `Error: ${(err as Error).message}`);
    } finally {
      setIsPublishing(false);
    }
  }, [manifest, onManifestRef, showStatus]);

  /** Publish: asks first while components changed since it was written are unchanged */
  const requestPublish = useCallback(() => {
    const outdated = manifest ? outdatedOf(opened, manifest) : [];
    if (outdated.length > 0) setAskingOutdated(outdated);
    else void publishManifest();
  }, [manifest, opened, publishManifest]);

  const deleteManifest = useCallback(async () => {
    setAskingDelete(false);
    if (!manifest) return;
    setIsPublishing(true);
    try {
      const { signAndPublish, getPublicKey } = await import('@stufftr/signer');
      const pubkey = await getPublicKey();
      const { publishResults } = await signAndPublish(manifestDeleteEvent(manifest.id, pubkey));
      if (publishResults.success > 0) {
        onManifestRef?.(undefined);
        showStatus('success', `Deleted from ${publishResults.success} relay(s)`);
      } else {
        showStatus('error', 'Failed to delete');
      }
    } catch (err) {
      showStatus('error', `Error: ${(err as Error).message}`);
    } finally {
      setIsPublishing(false);
    }
  }, [manifest, onManifestRef, showStatus]);

  const activeTabContent =
    activeTab === 'publish' ? (
      <PublishTab
        currentPubkey={currentPubkey}
        isPublishing={isPublishing}
        manifest={manifest}
        blocked={blocked}
        onDelete={() => setAskingDelete(true)}
        onPublish={requestPublish}
        status={status}
      />
    ) : activeTab === 'my' ? (
      <ManifestFeedTab
        description="Your published manifests. Click Edit on any card to load it into the editor."
        authors={currentPubkey ? [currentPubkey] : undefined}
        editable
        onEditRequest={handleEditRequest}
      />
    ) : (
      <ManifestFeedTab
        description="Manifests published by all users. Click Edit to load one into the editor."
        onEditRequest={handleEditRequest}
      />
    );

  return (
    <div style={styles.panel}>
      <h2 style={styles.panelTitle}>🌐 Nostr Manifests (NIP-78)</h2>
      <str-tabs
        selected={activeTab}
        onstr-select={(e: CustomEvent<{ selected: string }>) =>
          setActiveTab(PANEL_TABS.find((tab) => tab === e.detail.selected) ?? 'publish')
        }
      >
        {PANEL_TABS.map((tab) => (
          <str-section key={tab} id={tab} label={TAB_LABELS[tab]}>
            {activeTab === tab && activeTabContent}
          </str-section>
        ))}
      </str-tabs>
      {dialogDefined && (
        <str-confirm-dialog
          open={askingDelete && !!manifest}
          variant="danger"
          message={`Delete manifest "${manifest?.id ?? ''}" from relays? This publishes an empty replacement.`}
          confirmLabel="Delete"
          onstr-confirm={() => void deleteManifest()}
          onstr-cancel={() => setAskingDelete(false)}
        />
      )}
      {dialogDefined && (
        <str-confirm-dialog
          open={askingOutdated.length > 0}
          heading={creatorMessages.outdatedHeading}
          message={askingOutdated.map(creatorMessages.outdated).join(' ')}
          confirmLabel={creatorMessages.publishAnyway}
          onstr-confirm={() => void publishManifest()}
          onstr-cancel={() => setAskingOutdated([])}
        />
      )}
    </div>
  );
}
