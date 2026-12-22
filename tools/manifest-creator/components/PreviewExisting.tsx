'use client';

/**
 * The preview's Editing and Viewing (#560 step 6): the post picked, edited or shown by `StrPost`
 * with the manifest as written; a wiki page's versions under it, each to open or edit from.
 */

import { type SignedEvent, StrPost } from '@stufftr/react';
import type { Picked } from './PreviewPick';
import type { PreviewType } from './previewPost';
import { EntityVersions } from './wiki/EntityVersions';
import { styles } from './wiki/wikiPanelStyles';

interface PreviewExistingProps {
  type: PreviewType;
  mode: 'edit' | 'view';
  picked?: Picked;
  /** Edit from this version (a wiki page's older one) */
  onEditFrom: (event: SignedEvent) => void;
  /** Its new version, published */
  onPublished: (event: SignedEvent) => void;
}

export function PreviewExisting({
  type,
  mode,
  picked,
  onEditFrom,
  onPublished,
}: PreviewExistingProps) {
  if (!picked)
    return (
      <div style={styles.infoBox}>
        Pick a post above to {mode === 'edit' ? 'edit' : 'view'} it with the manifest as written.
      </div>
    );
  const { event, events, dTag } = picked;
  if (mode === 'edit') {
    const newest = events && events.length > 0 ? events[0] : undefined;
    return (
      <>
        {dTag && newest && newest.id !== event.id && (
          <div style={styles.infoBox}>
            Editing from the version by <code>{event.pubkey.slice(0, 8)}…</code> of{' '}
            {new Date(event.created_at * 1000).toLocaleString()}.
          </div>
        )}
        <StrPost
          key={event.id}
          mode="edit"
          {...type}
          event={event}
          onPublished={(e: CustomEvent) => {
            const published = (e.detail as { events?: SignedEvent[] } | undefined)?.events?.[0];
            if (published) onPublished(published);
          }}
        />
      </>
    );
  }
  return (
    <>
      <StrPost
        key={event.id}
        mode="view"
        {...type}
        events={events ?? [event]}
        shown={event}
        showKind
        showTags
      />
      {dTag && (
        <EntityVersions
          type={type}
          dTag={dTag}
          onEditFrom={(version) => onEditFrom(version as SignedEvent)}
        />
      )}
    </>
  );
}
