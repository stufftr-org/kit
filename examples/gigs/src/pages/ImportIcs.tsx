import {
  DEFAULT_EVENT_DUPLICATE_MESSAGES,
  duplicateTitle,
  type EventDuplicate,
  eventFacts,
  findEventDuplicates,
} from '@stufftr/calendar';
import { draftFormatId, type IcsDraft, icsToDrafts } from '@stufftr/calendar/ics';
import { addressOfEvent } from '@stufftr/core/nostr/address';
import { knownPublicKey, type SignedEvent } from '@stufftr/signer';
import { useEffect, useRef, useState } from 'react';
import { GIG_MANIFEST } from '../lib/manifests';
import { eventLink } from '../lib/routes';

type Found = EventDuplicate<SignedEvent>[];

/**
 * Events already on Nostr that may be each draft's, by uid: not the user's own copy of the same
 * entry (importing again updates that one)
 */
async function alreadyThere(drafts: IcsDraft[]): Promise<Map<string, Found>> {
  const pubkey = knownPublicKey();
  // Private entries aren't offered, nor searched for
  const offered = drafts.filter((d) => !d.private);
  const found = await findEventDuplicates(
    offered.map((d) =>
      eventFacts(GIG_MANIFEST, d.formData, pubkey ? { pubkey, d: d.dTag } : undefined)
    )
  );
  return new Map(offered.map((d, i) => [d.uid, found[i] ?? []]));
}

/** "Maybe already on Nostr: <title> (why)" for a draft */
function AlreadyThere({ found }: { found: Found | undefined }) {
  if (!found?.length) return null;
  const m = DEFAULT_EVENT_DUPLICATE_MESSAGES;
  return (
    <span className="str-hint">
      {' '}
      · {m.found}{' '}
      {found.map(({ event, reasons }, i) => {
        const address = addressOfEvent(event) ?? '';
        return (
          <span key={address}>
            {i > 0 && ', '}
            <a href={eventLink(address)}>{duplicateTitle(event, m)}</a> ({m.why(reasons)})
          </span>
        );
      })}
    </span>
  );
}

/** One draft in the composer, to check and publish */
function DraftComposer({ draft }: { draft: IcsDraft }) {
  const ref = useRef<HTMLElementTagNameMap['str-post']>(null);
  // In braces: some browsers' scrollIntoView returns something, which React would call as a cleanup
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  return (
    <str-post
      ref={ref}
      mode="compose"
      postType={GIG_MANIFEST.id}
      format={draftFormatId(draft)}
      dTag={draft.dTag}
      values={draft.formData}
    />
  );
}

/** Importing gigs from an .ics file: each is checked by the user before it's published */
export function ImportIcs() {
  const [drafts, setDrafts] = useState<IcsDraft[]>();
  const [reviewing, setReviewing] = useState<IcsDraft>();
  const [elsewhere, setElsewhere] = useState<Map<string, Found>>(new Map());
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReviewing(undefined);
    setElsewhere(new Map());
    const found = icsToDrafts(await file.text());
    setDrafts(found);
    setElsewhere(await alreadyThere(found));
  };
  return (
    <>
      <h2>Import from a calendar (.ics)</h2>
      <p className="str-hint">
        E.g. Facebook's export of your events. Each event is checked by you before it's published;
        importing the same file again updates the events instead of adding copies. Events that may
        be on Nostr already are linked, to RSVP there instead.
      </p>
      <input
        type="file"
        accept=".ics,text/calendar"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      {drafts && (
        <ul className="drafts">
          {drafts.length === 0 && <li>No events in this file.</li>}
          {drafts.map((d) => (
            <li key={d.uid}>
              <strong>{String(d.formData.title ?? d.uid)}</strong> ·{' '}
              {String((d.formData.when as { start?: string } | undefined)?.start ?? '')}{' '}
              {d.private ? (
                <em>(private: not offered)</em>
              ) : (
                <button type="button" className="str-button" onClick={() => setReviewing(d)}>
                  Review
                </button>
              )}
              <AlreadyThere found={elsewhere.get(d.uid)} />
            </li>
          ))}
        </ul>
      )}
      {reviewing && <DraftComposer key={reviewing.uid} draft={reviewing} />}
    </>
  );
}
