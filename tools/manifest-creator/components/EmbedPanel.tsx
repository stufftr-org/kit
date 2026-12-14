'use client';

/** Embed: the manifest on any site, as a snippet or a page put online (@stufftr/embed) */

import type { NostrPostEmbed } from '@stufftr/embed/web';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { useEffect, useRef, useState } from 'react';

export function EmbedPanel({
  manifest,
  manifestRef,
}: {
  manifest: NostrPostManifest;
  manifestRef?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [element, setElement] = useState<NostrPostEmbed | undefined>();

  const open = async () => {
    if (element) return;
    const { loadEmbed } = await import('@stufftr/embed/web');
    await loadEmbed();
    const embed = document.createElement('str-post-embed');
    embed.component = 'composer';
    embed.preview = true;
    host.current?.replaceChildren(embed);
    setElement(embed);
  };

  useEffect(() => {
    if (!element) return;
    element.initial = manifestRef
      ? { 'manifest-ref': manifestRef }
      : { manifest: JSON.stringify(manifest) };
  }, [element, manifest, manifestRef]);

  return (
    <details className="str-card str-outlined theme-panel" onToggle={() => void open()}>
      <summary className="str-title">Embed</summary>
      <p className="str-hint">Put this post type on any website, or share it as a page.</p>
      <div ref={host} />
    </details>
  );
}
