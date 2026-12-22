'use client';

/**
 * Picks an existing post for the preview to edit or view (#560 step 6): an entity of a wiki type
 * by its search (its page as the wiki shows it, and every version), the latest posts of any other
 * type.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { entityPrefill } from '@stufftr/plugin-wiki-entity';
import { manifestPostsFilter } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/react';
import { wikiPageOf } from '@stufftr/wiki';
import { useEffect, useState } from 'react';
import { EntityBrowser } from './wiki/EntityBrowser';
import { styles } from './wiki/wikiPanelStyles';

/** A post picked: the event shown or edited, and the other versions of a wiki page */
export interface Picked {
  event: SignedEvent;
  events?: SignedEvent[];
  /** A wiki page's d-tag */
  dTag?: string;
}

interface PreviewPickProps {
  manifest: NostrPostManifest;
  wiki: boolean;
  picked?: Picked;
  onPick: (picked: Picked) => void;
  /** A wiki type's "+ New": the name searched for, as a new page's values */
  onNew: (values: Record<string, unknown>) => void;
}

const titleOf = (event: SignedEvent): string =>
  event.tags.find((tag) => tag[0] === 'title')?.[1] ??
  (event.content.slice(0, 80) || event.id.slice(0, 12));

/** The latest posts of the type, from the default relays */
function LatestPosts({ manifest, picked, onPick }: Omit<PreviewPickProps, 'wiki' | 'onNew'>) {
  const [posts, setPosts] = useState<SignedEvent[]>();
  const filterKey = JSON.stringify(manifestPostsFilter(manifest));
  useEffect(() => {
    let current = true;
    setPosts(undefined);
    void import('@stufftr/signer')
      .then(({ fetchEvents }) => fetchEvents({ ...JSON.parse(filterKey), limit: 20 }))
      .catch((): SignedEvent[] => [])
      .then((found) => {
        if (current) setPosts([...found].sort((a, b) => b.created_at - a.created_at));
      });
    return () => {
      current = false;
    };
  }, [filterKey]);
  if (!posts) return <p style={styles.status}>Loading the latest posts of this type…</p>;
  if (posts.length === 0) return <p style={styles.status}>No posts of this type found.</p>;
  return (
    <div style={{ ...styles.list, maxHeight: '240px' }}>
      {posts.map((event) => (
        <button
          key={event.id}
          type="button"
          style={styles.listItem(event.id === picked?.event.id)}
          aria-current={event.id === picked?.event.id}
          onClick={() => onPick({ event })}
        >
          <div style={styles.itemMain}>
            <div style={styles.itemTitle}>{titleOf(event)}</div>
            <div style={styles.itemMeta}>
              <span style={styles.mono}>{event.pubkey.slice(0, 8)}…</span> ·{' '}
              {new Date(event.created_at * 1000).toLocaleString()}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

export function PreviewPick({ manifest, wiki, picked, onPick, onNew }: PreviewPickProps) {
  const [loading, setLoading] = useState<string>();
  if (!wiki) return <LatestPosts manifest={manifest} picked={picked} onPick={onPick} />;
  const select = (dTag: string) => {
    setLoading(dTag);
    wikiPageOf(dTag)
      .catch(() => null)
      .then((page) => {
        setLoading(undefined);
        if (page?.shown)
          onPick({ event: page.shown as SignedEvent, events: page.events as SignedEvent[], dTag });
      });
  };
  return (
    <>
      <EntityBrowser
        manifest={manifest}
        selectedDTag={picked?.dTag}
        onSelect={select}
        onNew={(name) => onNew(name ? entityPrefill(manifest, name) : {})}
      />
      {loading && <p style={styles.status}>Loading {loading}…</p>}
    </>
  );
}
