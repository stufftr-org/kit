'use client';

import { type SignedEvent, StrPost } from '@stufftr/react';
import type { WikiEvent } from '@stufftr/wiki';
import { useCallback, useState } from 'react';
import { useWikiPage } from './WikiPost';
import { styles } from './wikiPanelStyles';

interface EntityEditorProps {
  /** The manifest's post type, as registered for the preview */
  postType: string;
  /** Entity to edit; unset for a new one */
  dTag?: string;
  /** Version to edit from; newest when unset */
  baseEvent?: WikiEvent;
  prefill?: Record<string, unknown>;
  onUseNewest: () => void;
  onPublished: (dTag: string) => void;
}

type Published = CustomEvent<{ events?: SignedEvent[] } | undefined>;

/**
 * An entity's page composed or edited by `StrPost` with the manifest's post type (#698, Q20),
 * noting which version it starts from, plus the event it published
 */
export function EntityEditor({
  postType,
  dTag,
  baseEvent,
  prefill,
  onUseNewest,
  onPublished,
}: EntityEditorProps) {
  const [published, setPublished] = useState<SignedEvent>();
  const page = useWikiPage(baseEvent ? undefined : dTag);
  const event = baseEvent ?? page?.shown;

  const handlePublished = useCallback(
    (e: Published) => {
      const signed = e.detail?.events?.[0];
      setPublished(signed);
      const d = signed?.tags.find((tag) => tag[0] === 'd')?.[1];
      if (d) onPublished(d);
    },
    [onPublished]
  );

  if (dTag && !event)
    return <p style={styles.status}>{page === undefined ? 'Loading…' : 'No page found.'}</p>;
  return (
    <>
      {baseEvent && (
        <div style={styles.infoBox}>
          Editing from the version by <code>{baseEvent.pubkey.slice(0, 8)}…</code> of{' '}
          {new Date(baseEvent.created_at * 1000).toLocaleString()}.{' '}
          <button type="button" className="str-button str-small" onClick={onUseNewest}>
            Use the newest version
          </button>
        </div>
      )}
      <StrPost
        mode={dTag ? 'edit' : 'compose'}
        postType={postType}
        event={event as SignedEvent | undefined}
        values={dTag ? undefined : prefill}
        onPublished={handlePublished}
      />
      {published ? (
        <div>
          <p style={styles.sectionTitle}>Published event</p>
          <div style={styles.eventCard}>
            <pre style={styles.eventJson}>{JSON.stringify(published, null, 2)}</pre>
          </div>
        </div>
      ) : null}
    </>
  );
}
