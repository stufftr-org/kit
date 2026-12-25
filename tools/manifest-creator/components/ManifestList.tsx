'use client';

/**
 * Published post types and pages (Q40.5 on #560): a feed of kind-30078 events with the
 * `manifest` label, each shown compactly with the manifest listing (`MANIFEST_LISTING_ID` of
 * `@stufftr/render/manifestListing`: name, description, version; the author is the card's).
 * "Mine" lists the signed-in user's, "Everyone's" all of them. Edit on one opens it in the editor;
 * Delete is in each post's ⋯ menu, publishing and its event in the editor's own.
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { Envelope } from '@stufftr/manifest/envelope';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { NIP78_KIND } from '@stufftr/manifest/nip78';
import { NostrPostFeed } from '@stufftr/react';
import {
  MANIFEST_LIST_FILTER,
  MANIFEST_LISTING_ID,
  registerManifestListing,
} from '@stufftr/render/manifestListing';
import type { SignedEvent } from '@stufftr/web';
import { useCallback, useEffect, useState } from 'react';
import { creatorMessages } from '../lib/creatorMessages';

const TABS = ['mine', 'all'] as const;
type ListTab = (typeof TABS)[number];

export function ManifestList({
  onOpen,
}: {
  /** The manifest, its address and its event (whose author decides: update or extension) */
  onOpen: (manifest: Envelope, ref: string, event: SignedEvent) => void;
}) {
  const [tab, setTab] = useState<ListTab>('mine');
  const [me, setMe] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();

  useEffect(() => {
    void import('@stufftr/ui/web/tabs');
    const stop = registerManifestListing();
    // Who is signed in, as far as known: opening the list asks no signer (review 6471350205);
    // any signer's sign-ins, outs and switches change it
    let unfollow = () => {};
    let left = false;
    void import('@stufftr/signer').then(({ knownPublicKey, onKnownPublicKeyChange }) => {
      if (left) return;
      setMe(knownPublicKey());
      unfollow = onKnownPublicKeyChange(setMe);
    });
    return () => {
      left = true;
      stop();
      unfollow();
    };
  }, []);

  const open = useCallback(
    (event: SignedEvent) => {
      const manifest = eventToEnvelope(event);
      const d = dTagOf(event);
      if (!manifest || !d) {
        setProblem(creatorMessages.notReadable);
        return;
      }
      setProblem(undefined);
      onOpen(manifest, `${NIP78_KIND}:${event.pubkey}:${d}`, event);
    },
    [onOpen]
  );

  const feed = (authors?: string[]) => (
    <NostrPostFeed
      {...(authors ? { authors } : {})}
      kinds={[NIP78_KIND]}
      tagFilters={MANIFEST_LIST_FILTER}
      manifestRef={MANIFEST_LISTING_ID}
      limit={50}
      commentsEnabled={false}
      reactionsEnabled={false}
      editable
      onEditRequest={(event) => open(event)}
    />
  );

  return (
    <section className="str-card str-outlined manifest-list">
      <h2 className="str-title">{creatorMessages.listHeading}</h2>
      {problem ? <p className="str-message str-error">{problem}</p> : null}
      <str-tabs
        selected={tab}
        onstr-select={(e: CustomEvent<{ selected: string }>) =>
          setTab(TABS.find((t) => t === e.detail.selected) ?? 'mine')
        }
      >
        {TABS.map((t) => (
          <str-section key={t} id={t} label={creatorMessages.listTabs[t]}>
            {tab === t ? (
              t === 'all' ? (
                feed()
              ) : me ? (
                feed([me])
              ) : (
                <p className="str-hint">{creatorMessages.signInForMine}</p>
              )
            ) : null}
          </str-section>
        ))}
      </str-tabs>
    </section>
  );
}
