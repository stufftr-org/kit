'use client';

import type { Envelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { entityPrefill } from '@stufftr/plugin-wiki-entity';
import type { WikiEvent } from '@stufftr/wiki';
import { useCallback, useEffect, useRef, useState } from 'react';
import { registerEntityManifests } from '../lib/entityManifests';
import { usePreview } from './previewPost';
import { EntityBrowser } from './wiki/EntityBrowser';
import { EntityEditor } from './wiki/EntityEditor';
import { EntityVersions } from './wiki/EntityVersions';
import { WikiPageView } from './wiki/WikiPost';
import { styles } from './wiki/wikiPanelStyles';

interface WikiPreviewPanelProps {
  /** The manifest as written: `StrPost` draws its pages with it */
  envelope: Envelope;
  /** Its post, parents merged: what the entity search reads */
  manifest: NostrPostManifest;
  /** The published manifest's address, when it is published: pages link it */
  manifestRef?: string;
}

type Tab = 'view' | 'edit' | 'versions';

const TAB_LABELS: Record<Tab, string> = {
  view: '🔍 View',
  edit: '✏️ Edit',
  versions: '🕘 Versions',
};

/** What the panel works on: an existing entity, or a new one being written */
type Target = { kind: 'entity'; dTag: string } | { kind: 'new'; prefill: Record<string, unknown> };

/**
 * Find an entity of this manifest's type, then view it, edit it (from the
 * newest or any older version), browse its versions or find its reviews.
 */
export function WikiPreviewPanel({ envelope, manifest, manifestRef }: WikiPreviewPanelProps) {
  const [componentsLoaded, setComponentsLoaded] = useState(false);
  const [componentsError, setComponentsError] = useState(false);
  const [target, setTarget] = useState<Target>();
  const [tab, setTab] = useState<Tab>('view');
  /** Version the editor starts from; newest when unset */
  const [baseEvent, setBaseEvent] = useState<WikiEvent>();
  // The manifest as StrPost's post type: under its address when published, so pages link it
  const typed = useRef<Record<string, unknown>>({});
  const preview = usePreview(envelope, typed, manifestRef);

  // Load wiki web components client-side
  useEffect(() => {
    Promise.all([
      import('@stufftr/ui/web/tabs'),
      import('@stufftr/web/render'),
      import('@stufftr/wiki/web'),
      import('@stufftr/plugin-wiki-entity/web'),
    ])
      .then(() => setComponentsLoaded(true))
      .catch(() => setComponentsError(true));
  }, []);

  // Let entity pickers in the editor create entities with these manifests
  useEffect(() => {
    void registerEntityManifests(manifest);
  }, [manifest]);

  const selectEntity = (dTag: string) => {
    setTarget({ kind: 'entity', dTag });
    setBaseEvent(undefined);
  };

  // A taken name is handled by the post type's StrWikiSlug, which asks for a detail
  const startNew = (name: string) => {
    setTarget({ kind: 'new', prefill: name ? entityPrefill(manifest, name) : {} });
    setBaseEvent(undefined);
    setTab('edit');
  };

  const editFrom = (version: WikiEvent) => {
    setBaseEvent(version);
    setTab('edit');
  };

  // Show what was just published
  const onPublished = useCallback((published: string) => {
    setTarget({ kind: 'entity', dTag: published });
    setBaseEvent(undefined);
    setTab('view');
  }, []);

  const tabs: Tab[] = target?.kind === 'entity' ? ['view', 'edit', 'versions'] : ['edit'];
  const activeTab = tabs.includes(tab) ? tab : 'edit';
  const dTag = target?.kind === 'entity' ? target.dTag : undefined;

  return (
    <div style={styles.panel}>
      <EntityBrowser
        manifest={manifest}
        selectedDTag={dTag}
        onSelect={selectEntity}
        onNew={startNew}
      />

      {componentsError && (
        <div
          style={{
            color: 'var(--str-color-error)',
            padding: '0.75rem 1.25rem',
            fontSize: 'var(--str-text-md)',
          }}
        >
          Failed to load wiki components. Check that <code>@stufftr/wiki</code> and{' '}
          <code>@stufftr/plugin-wiki-entity</code> are installed.
        </div>
      )}

      {!target ? (
        <div style={styles.body}>
          <div style={styles.infoBox}>
            Search for an entity of this type to view, edit or review it, or use{' '}
            <strong>+ New</strong> to create one.
          </div>
        </div>
      ) : (
        <>
          <div style={styles.entityHeader}>
            <h3 style={styles.entityTitle}>{dTag ?? 'New entity'}</h3>
          </div>
          <str-tabs
            selected={activeTab}
            onstr-select={(e: CustomEvent<{ selected: string }>) =>
              setTab(tabs.find((t) => t === e.detail.selected) ?? 'edit')
            }
          >
            {tabs.map((t) => (
              <str-section key={t} id={t} label={TAB_LABELS[t]}>
                {activeTab === t && componentsLoaded && preview && (
                  <div style={styles.body} key={preview.version}>
                    {t === 'view' && dTag && <WikiPageView postType={preview.ref} dTag={dTag} />}

                    {t === 'edit' && (
                      <EntityEditor
                        key={dTag ?? 'new'}
                        postType={preview.ref}
                        dTag={dTag}
                        baseEvent={baseEvent}
                        prefill={target.kind === 'new' ? target.prefill : undefined}
                        onUseNewest={() => setBaseEvent(undefined)}
                        onPublished={onPublished}
                      />
                    )}

                    {t === 'versions' && dTag && (
                      <EntityVersions postType={preview.ref} dTag={dTag} onEditFrom={editFrom} />
                    )}
                  </div>
                )}
              </str-section>
            ))}
          </str-tabs>
        </>
      )}
    </div>
  );
}
