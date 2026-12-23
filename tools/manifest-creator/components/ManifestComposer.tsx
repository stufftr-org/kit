'use client';

/**
 * The manifest editor (#697, Q40.2 on #560): a `StrPost` of the manifest form (`editManifest` of
 * `@stufftr/web/manifest-editor`), the same parts plain-HTML pages use. Its keys are fields and its
 * body the spec field (the tree, and each element's props as a form generated from its contract,
 * which stand side by side, stacked or one at a time by its width); its ⋯ menu switches to the
 * manifest as JSON and shows the event to publish. Publish signs the manifest (kind 30078) and
 * publishes it. The examples are its parents by id.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { SignedEvent } from '@stufftr/web';
import type { StrPost } from '@stufftr/web/post';
import { useEffect, useRef } from 'react';
import { EXAMPLES } from '../lib/examples';

export interface ManifestComposerProps {
  /** Where it starts: set again to open another manifest */
  manifest: Envelope;
  /**
   * The published event it was opened from: the editor then follows its author, as `StrPost` does
   * for any manifest event (`bindManifestEvent`): the user's own updates it, someone else's is
   * extended (#691)
   */
  event?: SignedEvent;
  /** After each change: the manifest as written and its issues */
  onChange: (manifest: Envelope | undefined, issues: readonly ManifestIssue[]) => void;
  /** The published manifest event */
  onPublished?: (event: { pubkey: string; tags: string[][] }) => void;
}

/** The components and fields a manifest may place, registered before the editor checks it */
async function loadParts(): Promise<void> {
  await Promise.all([
    import('@stufftr/web/render'),
    import('@stufftr/web/built-in-fields'),
    import('@stufftr/plugin-spec/web'),
    import('@stufftr/web/components'),
    import('@stufftr/calendar/components'),
    import('@stufftr/wiki/components'),
  ]);
  // The examples are the parents an `extends` may name by id
  const { registerManifestAt } = await import('@stufftr/manifest/lookup');
  for (const example of Object.values(EXAMPLES)) registerManifestAt(example.id, example);
}

/** Opens the manifest in the editor: by its event when it has one, else as written */
export async function openIn(post: StrPost, manifest: Envelope, event: SignedEvent | undefined) {
  if (event) {
    post.event = event;
    return;
  }
  post.event = undefined;
  const { editManifest } = await import('@stufftr/web/manifest-editor');
  await editManifest(post, manifest);
}

export function ManifestComposer({
  manifest,
  event,
  onChange,
  onPublished,
}: ManifestComposerProps) {
  const host = useRef<HTMLDivElement>(null);
  const element = useRef<StrPost | null>(null);
  const handlers = useRef({ onChange, onPublished });
  handlers.current = { onChange, onPublished };
  // The manifest when the element is ready; later ones are set by the second effect
  const latest = useRef({ manifest, event });
  latest.current = { manifest, event };
  const checks = useRef(0);

  useEffect(() => {
    let stopped = false;
    // The values typed: the manifest they make, and its check (the spec field's, cached)
    const change = (e: Event) => {
      const values = (e as CustomEvent<{ state?: { post?: Record<string, unknown> } }>).detail.state
        ?.post;
      const post = element.current;
      if (!values || !post?.jsonCodec) return;
      const written = post.jsonCodec.toJson(values) as Envelope;
      const run = ++checks.current;
      void import('@stufftr/plugin-spec').then(({ checkedSpec }) =>
        checkedSpec(written).then((loaded) => {
          if (run === checks.current) handlers.current.onChange(written, loaded.issues);
        })
      );
    };
    const published = (e: Event) => {
      const event = (e as CustomEvent<{ events: { pubkey: string; tags: string[][] }[] }>).detail
        .events[0];
      if (event) handlers.current.onPublished?.(event);
    };
    void loadParts().then(async () => {
      if (stopped || !host.current) return;
      const post = document.createElement('str-post');
      post.addEventListener('str-state-change', change);
      post.addEventListener('str-post-published', published);
      host.current.replaceChildren(post);
      element.current = post;
      await openIn(post, latest.current.manifest, latest.current.event);
    });
    return () => {
      stopped = true;
      element.current?.removeEventListener('str-state-change', change);
      element.current?.removeEventListener('str-post-published', published);
    };
    // The element is made once
  }, []);

  useEffect(() => {
    const post = element.current;
    if (post) void openIn(post, manifest, event);
  }, [manifest, event]);

  return <div ref={host} className="manifest-composer" data-testid="manifest-composer" />;
}
