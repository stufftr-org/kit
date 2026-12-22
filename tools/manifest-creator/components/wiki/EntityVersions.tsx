'use client';

import { entitySnippet } from '@stufftr/plugin-wiki-entity';
import { defaultResolver, fetchEntityVersions, type WikiEvent } from '@stufftr/wiki';
import { useEffect, useState } from 'react';
import type { PreviewType } from '../previewPost';
import { WikiPostView } from './WikiPost';
import { styles } from './wikiPanelStyles';

interface EntityVersionsProps {
  /** The preview's post type: the manifest as written */
  type: PreviewType;
  dTag: string;
  /** Load this version into the editor */
  onEditFrom: (version: WikiEvent) => void;
}

/** Every published version of an entity; open one read-only or edit from it. */
export function EntityVersions({ type, dTag, onEditFrom }: EntityVersionsProps) {
  const [versions, setVersions] = useState<WikiEvent[]>();
  const [opened, setOpened] = useState<WikiEvent>();

  useEffect(() => {
    let cancelled = false;
    setVersions(undefined);
    setOpened(undefined);
    fetchEntityVersions(dTag)
      .catch((): WikiEvent[] => [])
      .then((found) => {
        if (!cancelled) setVersions(found);
      });
    return () => {
      cancelled = true;
    };
  }, [dTag]);

  if (!versions) return <p style={styles.status}>Loading versions…</p>;
  if (versions.length === 0) return <p style={styles.status}>No versions found.</p>;

  const shownId = defaultResolver(versions)?.id;

  return (
    <div>
      <p style={styles.sectionTitle}>{versions.length} version(s), newest first</p>
      <div style={{ ...styles.list, maxHeight: '280px', marginBottom: '1rem' }}>
        {versions.map((version) => {
          const title = version.tags.find((t) => t[0] === 'title')?.[1] ?? dTag;
          const snippet = entitySnippet(version.tags, version.content);
          return (
            <div key={version.id} style={styles.listItem(version.id === opened?.id)}>
              <div style={styles.itemMain}>
                <div style={styles.itemTitle}>
                  {title}
                  {version.id === shownId && (
                    <span
                      style={{
                        ...styles.mono,
                        marginLeft: '0.5rem',
                        color: 'var(--str-color-primary)',
                      }}
                    >
                      shown
                    </span>
                  )}
                </div>
                <div style={styles.itemMeta}>
                  <span style={styles.mono}>{version.pubkey.slice(0, 8)}…</span> ·{' '}
                  {new Date(version.created_at * 1000).toLocaleString()}
                  {snippet && ` · ${snippet}`}
                </div>
              </div>
              <button
                type="button"
                className="str-button str-small"
                onClick={() => setOpened(version)}
              >
                Open
              </button>
              <button
                type="button"
                className="str-button str-small"
                onClick={() => onEditFrom(version)}
              >
                Edit from this
              </button>
            </div>
          );
        })}
      </div>
      {opened && <WikiPostView type={type} shown={opened} />}
    </div>
  );
}
