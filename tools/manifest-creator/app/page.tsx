'use client';

import { resolveManifest } from '@stufftr/manifest/manifest';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { useEffect, useRef, useState } from 'react';
import { AdvancedModeToggle } from '../components/AdvancedModeToggle';
import { ColorSchemeSwitch } from '../components/ColorSchemeSwitch';
import { EmbedPanel } from '../components/EmbedPanel';
import { ManifestEditor } from '../components/ManifestEditor';
import { ManifestNostrPanel } from '../components/ManifestNostrPanel';
import { PreviewPane } from '../components/PreviewPane';
import { TestModeLog, TestModeToggle } from '../components/TestModePanel';
import { ThemePanel } from '../components/ThemePanel';
import { WikiPreviewPanel } from '../components/WikiPreviewPanel';
import { registerEntityManifests } from '../lib/entityManifests';
import { EXAMPLE_MANIFESTS } from '../lib/examples';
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

/** A wiki entity manifest: has wikiConfig, or maps only to kind 30818 */
function isWikiManifest(m: NostrPostManifest): boolean {
  if ('wikiConfig' in m) return true;
  const targets = m.fields.flatMap((f) => f.mapTo);
  return targets.length > 0 && targets.every((t) => t.kind === 30818);
}

async function fetchParentManifests(
  refs: string[],
  signal: AbortSignal
): Promise<NostrPostManifest[]> {
  // Example manifests are parents by their id (e.g. the BJCP style list); others come from relays
  await registerEntityManifests();
  const { getManifest } = await import('@stufftr/manifest/registered');
  const { fetchManifestByATag } = await import('@stufftr/manifest/lookup');
  if (signal.aborted) return [];
  const results = await Promise.all(
    refs.map(async (ref) => getManifest(ref) ?? (await fetchManifestByATag(ref))?.manifest)
  );
  if (signal.aborted) return [];
  return results.filter((p): p is NostrPostManifest => p !== undefined);
}

function mergeWithParents(
  manifest: NostrPostManifest,
  parents: NostrPostManifest[]
): NostrPostManifest {
  if (parents.length === 0) return manifest;
  const base = parents.slice(1).reduce((acc, cur) => resolveManifest(cur, acc), parents[0]);
  return resolveManifest(manifest, base);
}

export default function Home() {
  const [manifest, setManifest] = useState<NostrPostManifest>(EXAMPLE_MANIFESTS.simple);
  const [fetchedParents, setFetchedParents] = useState<NostrPostManifest[]>([]);
  const [resolvedManifest, setResolvedManifest] = useState<NostrPostManifest>(manifest);
  const [isResolvingParents, setIsResolvingParents] = useState(false);
  /** The `a` tag reference to the currently active manifest on Nostr */
  const [manifestRef, setManifestRef] = useState<string | undefined>();
  const resolveAbortRef = useRef<AbortController | null>(null);

  // Stable string key for the extends refs — only changes when the actual parent
  // references change, not on every unrelated manifest field edit.
  const extendsKey = Array.isArray(manifest.extends)
    ? manifest.extends.join('\n')
    : (manifest.extends ?? '');

  // Effect 1: fetch parents from relays only when the extends refs change.
  useEffect(() => {
    if (!extendsKey) {
      resolveAbortRef.current?.abort();
      resolveAbortRef.current = null;
      setIsResolvingParents(false);
      setFetchedParents([]);
      return;
    }

    resolveAbortRef.current?.abort();
    const controller = new AbortController();
    resolveAbortRef.current = controller;
    setIsResolvingParents(true);
    setFetchedParents([]);

    const refs = extendsKey
      .split('\n')
      .map((ref) => ref.trim())
      .filter(Boolean);

    if (refs.length === 0) {
      resolveAbortRef.current = null;
      setIsResolvingParents(false);
      setFetchedParents([]);
      return;
    }

    fetchParentManifests(refs, controller.signal)
      .then((parents) => {
        if (!controller.signal.aborted) {
          setFetchedParents(parents);
          setIsResolvingParents(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.warn('[manifest-creator] Could not resolve parent manifests:', err);
          setFetchedParents([]);
          setIsResolvingParents(false);
        }
      });

    return () => controller.abort();
  }, [extendsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Effect 2: recompute the resolved manifest locally whenever manifest fields or
  // the already-fetched parents change — no relay calls here.
  useEffect(() => {
    setResolvedManifest(mergeWithParents(manifest, fetchedParents));
  }, [manifest, fetchedParents]);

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
            <ColorSchemeSwitch />
          </div>
        </div>
        <TestModeLog />
      </header>

      <div className="creator-container">
        <ThemePanel />
        <EmbedPanel manifest={resolvedManifest} manifestRef={manifestRef} />
        <div className="creator-grid">
          <div>
            <ManifestEditor
              manifest={manifest}
              resolvedManifest={resolvedManifest}
              onChange={setManifest}
            />
            <ManifestNostrPanel
              manifest={manifest}
              onChange={setManifest}
              onManifestRef={setManifestRef}
            />
          </div>
          {isWikiManifest(resolvedManifest) ? (
            <WikiPreviewPanel manifest={resolvedManifest} manifestRef={manifestRef} />
          ) : (
            <PreviewPane
              manifest={resolvedManifest}
              manifestRef={manifestRef}
              isResolvingParents={isResolvingParents}
            />
          )}
        </div>
      </div>
    </>
  );
}
