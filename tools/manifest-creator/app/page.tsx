'use client';

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { Envelope } from '@stufftr/manifest/envelope';
import { resolveEnvelope } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { StrTheme } from '@stufftr/ui';
import type { SignedEvent } from '@stufftr/web';
import { useEffect, useState } from 'react';
import { AdvancedModeToggle } from '../components/AdvancedModeToggle';
import { EmbedPanel } from '../components/EmbedPanel';
import { ExamplePicker } from '../components/ExamplePicker';
import { ManifestComposer } from '../components/ManifestComposer';
import { ManifestList } from '../components/ManifestList';
import { PreviewPane } from '../components/PreviewPane';
import { TestModeLog, TestModeToggle } from '../components/TestModePanel';
import { DEFAULT_THEME, ThemeSwitch } from '../components/ThemeSwitch';
import { EXAMPLES, exampleByRef } from '../lib/examples';
import '../lib/localParts';

const styles = {
  title: {
    fontSize: 'var(--str-text-2xl)',
    fontWeight: 700,
    color: 'var(--str-color-primary)',
    margin: '0 0 0.5rem 0',
  },
  subtitle: {
    color: 'var(--str-color-on-surface-variant)',
    margin: 0,
  },
  headerRow: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '1rem',
    flexWrap: 'wrap',
  },
} as const;

/** A phone's tabs: the editor or the preview */
const PANELS = [
  { value: 'editor', label: 'Editor' },
  { value: 'preview', label: 'Preview' },
];

/** A parent of `extends`: an example (by id or address), else the manifest at that address */
async function findParent(ref: string): Promise<Envelope | undefined> {
  const example = exampleByRef(ref);
  if (example) return example;
  const { fetchManifestAt } = await import('@stufftr/manifest/lookup');
  const found = await fetchManifestAt(ref).catch(() => undefined);
  return (found as Envelope | undefined) ?? undefined;
}

/** The post a manifest describes (its parents merged), as the panels read it */
function usePost(manifest: Envelope | undefined): {
  /** None for a dashboard (its body's root isn't a `StrPost`) */
  post?: NostrPostManifest;
  resolving: boolean;
} {
  const [state, setState] = useState<{ post?: NostrPostManifest; resolving: boolean }>({
    resolving: false,
  });
  useEffect(() => {
    if (!manifest) return;
    let current = true;
    setState((was) => ({ ...was, resolving: true }));
    resolveEnvelope(manifest, findParent)
      .then(({ post }) => {
        if (current) setState({ ...(post ? { post } : {}), resolving: false });
      })
      .catch(() => {
        if (current) setState((was) => ({ ...was, resolving: false }));
      });
    return () => {
      current = false;
    };
  }, [manifest]);
  return state;
}

export default function Home() {
  /** The manifest the editor opens: an example, a new one, or one from Nostr */
  const [opened, setOpened] = useState<Envelope>(EXAMPLES.simple as Envelope);
  /** The manifest as written in the editor, after its last check */
  const [written, setWritten] = useState<Envelope | undefined>(opened);
  /** The `a` tag reference to the currently active manifest on Nostr */
  const [manifestRef, setManifestRef] = useState<string | undefined>();
  const { post, resolving } = usePost(written);
  /** The page's theme: the header's switch edits it (its Customize opens the full editor) */
  const [theme, setTheme] = useState<StrTheme>(DEFAULT_THEME);
  /** On a phone: the editor or the preview */
  const [tab, setTab] = useState<'editor' | 'preview'>('editor');
  // Its options are a property: drawn once the element is defined
  const [tabsReady, setTabsReady] = useState(false);
  useEffect(() => {
    void import('@stufftr/ui/web/segmented').then(() => setTabsReady(true));
  }, []);

  /** The published manifest's event opened from the list: its author decides (#691) */
  const [openedEvent, setOpenedEvent] = useState<SignedEvent | undefined>();
  /** Its address: the preview and the embed code use it while the editor edits that manifest */
  const [openedRef, setOpenedRef] = useState<string | undefined>();
  const open = (manifest: Envelope, ref?: string, event?: SignedEvent) => {
    setOpenedEvent(event);
    setOpenedRef(ref);
    setOpened(structuredClone(manifest));
    setWritten(manifest);
    // Set once the editor says it edits this one: someone else's opens as an extension (#691)
    setManifestRef(undefined);
  };

  return (
    <>
      <header className="creator-header">
        <div style={styles.headerRow}>
          <div>
            <h1 style={styles.title}>🎨 Manifest Creator</h1>
            <p style={styles.subtitle}>Visual tool for creating and testing stufftr manifests</p>
          </div>
          <div className="header-actions">
            <TestModeToggle />
            <AdvancedModeToggle />
            <ThemeSwitch theme={theme} onChange={setTheme} />
          </div>
        </div>
        <TestModeLog />
      </header>

      <div className="creator-container">
        {post ? <EmbedPanel manifest={post} manifestRef={manifestRef} /> : null}
        <div className="creator-tabs">
          {tabsReady && (
            <str-segmented
              label="Panel"
              options={PANELS}
              value={tab}
              onstr-segmented-change={(e: CustomEvent<{ value: string }>) =>
                setTab(e.detail.value === 'preview' ? 'preview' : 'editor')
              }
            />
          )}
        </div>
        <div className="creator-grid" data-tab={tab}>
          <div>
            <ExamplePicker current={written?.id} onOpen={(manifest) => open(manifest)} />
            <ManifestComposer
              manifest={opened}
              event={openedEvent}
              onEditing={(manifest, isEvents) => {
                setWritten(manifest);
                setManifestRef(isEvents ? openedRef : undefined);
              }}
              onChange={(manifest) => {
                if (manifest) setWritten(manifest);
              }}
              onPublished={(event) => {
                const d = dTagOf(event);
                if (d) setManifestRef(`30078:${event.pubkey}:${d}`);
              }}
            />
            <ManifestList onOpen={open} />
          </div>
          {written ? (
            <PreviewPane
              envelope={written}
              {...(post ? { manifest: post } : {})}
              {...(manifestRef ? { manifestRef } : {})}
              isResolvingParents={resolving}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
