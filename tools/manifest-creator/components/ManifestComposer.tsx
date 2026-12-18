'use client';

/**
 * The manifest editor (#697): `<str-dashboard-composer>` of `@stufftr/render`, the one editor the
 * creator and plain-HTML pages share. It edits the manifest element by element (`<str-spec-editor>`:
 * the tree, and each element's props as a form generated from its contract) or as JSON, checks it
 * against the registered components and shows it as a new post, an edited one or a shown one.
 * Publish signs the manifest (kind 30078) and publishes it. The examples are its parents by id.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { StrDashboardComposer } from '@stufftr/render/web/dashboard-composer';
import { useEffect, useRef } from 'react';
import { exampleByRef } from '../lib/examples';

export interface ManifestComposerProps {
  /** Where it starts: set again to open another manifest */
  manifest: Envelope;
  /** After each check: the manifest as written (undefined while it can't be drawn) and its issues */
  onChange: (manifest: Envelope | undefined, issues: readonly ManifestIssue[]) => void;
  /** The published manifest event */
  onPublished?: (event: { pubkey: string; tags: string[][] }) => void;
}

const resolve = async (ref: string) => exampleByRef(ref);

/** The components and fields a manifest may place, registered before the editor checks it */
async function loadParts(): Promise<void> {
  await Promise.all([
    import('@stufftr/render/web'),
    import('@stufftr/render/web/dashboard-composer'),
    import('@stufftr/web/built-in-fields'),
    import('@stufftr/web/components'),
    import('@stufftr/calendar/components'),
    import('@stufftr/wiki/components'),
  ]);
}

export function ManifestComposer({ manifest, onChange, onPublished }: ManifestComposerProps) {
  const host = useRef<HTMLDivElement>(null);
  const element = useRef<StrDashboardComposer | null>(null);
  const handlers = useRef({ onChange, onPublished });
  handlers.current = { onChange, onPublished };
  // The manifest when the element is ready; later ones are set by the second effect
  const latest = useRef(manifest);
  latest.current = manifest;

  useEffect(() => {
    let stopped = false;
    const change = (e: Event) => {
      const { manifest: written, issues } = (e as CustomEvent).detail as {
        manifest?: unknown;
        issues: ManifestIssue[];
      };
      handlers.current.onChange(written as Envelope | undefined, issues);
    };
    const published = (e: Event) => handlers.current.onPublished?.((e as CustomEvent).detail);
    void loadParts().then(() => {
      if (stopped || !host.current) return;
      const composer = document.createElement('str-dashboard-composer');
      composer.autoPublish = true;
      composer.resolve = resolve;
      composer.addEventListener('str-post-form-change', change);
      composer.addEventListener('str-post-published', published);
      host.current.replaceChildren(composer);
      element.current = composer;
      composer.manifest = latest.current;
    });
    return () => {
      stopped = true;
      element.current?.removeEventListener('str-post-form-change', change);
      element.current?.removeEventListener('str-post-published', published);
    };
    // The element is made once
  }, []);

  useEffect(() => {
    if (element.current) element.current.manifest = manifest;
  }, [manifest]);

  return <div ref={host} className="manifest-composer" data-testid="manifest-composer" />;
}
