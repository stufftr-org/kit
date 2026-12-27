import { isDryRun } from '@stufftr/signer';
import { addFilesToComposer } from '@stufftr/web';
import type { StrPost } from '@stufftr/web/post';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type GigDraft, unlinkedNames } from '../lib/ai';
import { addressOf, type Duplicate, findDuplicates, previewEvent } from '../lib/draft';
import { GIG_MANIFEST } from '../lib/manifests';
import { artistEditLink, artistLink, eventLink } from '../lib/routes';

/** The performers' links as players, so the user sees what the AI found (and from where) */
function PerformerLinks({ draft }: { draft: GigDraft }) {
  const withLinks = draft.performers.filter((p) => p.links.length);
  if (!withLinks.length) return null;
  return (
    <>
      <p className="str-hint">Performers' links:</p>
      {withLinks.map((p) => (
        <div className="performer" key={p.name}>
          <strong>{p.name}</strong>
          {p.links.map((link) => (
            <div key={link}>
              <str-embed url={link} />
              {draft.fromPoster.includes(link) && (
                <span className="str-message str-warning">
                  Read from the poster, not in the text: check it
                </span>
              )}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * Pages that lack links from the post can get them; performers without a page are picked in the
 * form, where "Create page" makes one
 */
function PerformerHints({ draft }: { draft: GigDraft }) {
  const updates = (draft.suggestions.performers ?? []).filter((s) => s.action === 'update');
  const withoutPage = unlinkedNames(draft.formData);
  return (
    <p className="str-hint">
      {updates.length > 0 && 'New links for '}
      {updates.map((s, i) => {
        const dTag = s.address?.split(':').slice(2).join(':') ?? '';
        return (
          <span key={s.address}>
            {i > 0 && '; '}
            <a href={artistLink(dTag)} target="_blank" rel="noreferrer">
              {s.label}
            </a>{' '}
            ({Object.values(s.prefill).flat().join(', ')}):{' '}
            <a href={artistEditLink(dTag, s.prefill)} target="_blank" rel="noreferrer">
              add them to the page
            </a>
          </span>
        );
      })}
      {updates.length > 0 && withoutPage.length > 0 && <br />}
      {withoutPage.length > 0 && (
        <>
          No artist page yet for <strong>{withoutPage.join(', ')}</strong>: publishing creates their
          pages, with their links (untick next to the publish button to leave them as names).
          Performers known only by a name are unticked.
        </>
      )}
    </p>
  );
}

/** Gigs that may be this one: RSVP there instead of adding it again */
function Duplicates({ draft }: { draft: GigDraft }) {
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  useEffect(() => {
    let current = true;
    void findDuplicates(draft.formData).then((found) => current && setDuplicates(found));
    return () => {
      current = false;
    };
  }, [draft]);
  if (!duplicates.length) return null;
  const samePage = duplicates.some((d) => d.samePage);
  return (
    <div className="str-message str-warning">
      {samePage ? 'Already on Nostr from the same page: ' : 'Maybe already on Nostr: '}
      {duplicates.map(({ event }, i) => {
        const address = addressOf(event) ?? '';
        const title = event.tags.find((t) => t[0] === 'title')?.[1] ?? address;
        return (
          <span key={address}>
            {i > 0 && ', '}
            <a href={eventLink(address)}>{title}</a>
          </span>
        );
      })}
      . RSVP there instead of adding it again?
    </div>
  );
}

/** How the draft will look */
function Preview({ draft }: { draft: GigDraft }) {
  const preview = useMemo(() => {
    try {
      return { event: previewEvent(draft.formData, draft.formatId) };
    } catch (error) {
      return { error: (error as Error).message };
    }
  }, [draft]);
  return (
    <>
      <p className="str-hint">How it will look:</p>
      {preview.event ? (
        <str-post
          mode="view"
          postType={GIG_MANIFEST.id}
          event={preview.event}
          hideParts={['menu']}
        />
      ) : (
        <p className="str-hint">Preview: {preview.error}</p>
      )}
    </>
  );
}

const EMPTY_FORM = {};

/**
 * Checking a draft (preview, duplicates, the performers' links) and correcting it in the
 * composer before publishing; without a draft, the empty form
 */
export function DraftReview({
  draft,
  saved,
  poster,
}: {
  draft?: GigDraft;
  /** A draft from the outbox (`openDraft`): its form, and its id to replace or remove it */
  saved?: { prefill: Record<string, unknown>; draftId: string };
  /** Poster chosen in step 1, forwarded to the composer's image field when checked (#565) */
  poster?: File;
}) {
  const [published, setPublished] = useState<string>();
  const section = useRef<HTMLElement>(null);
  const composer = useRef<StrPost>(null);
  // Shown below the steps before it: brought into view (the key remounts it for each draft)
  useEffect(() => {
    section.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  // Each poster goes in once: checking the box again doesn't add a second copy
  const added = useRef(new Set<File>());
  useEffect(() => {
    if (!poster || !composer.current || added.current.has(poster)) return;
    added.current.add(poster);
    void addFilesToComposer(composer.current, [poster]);
  }, [poster]);
  const onPublished = (e: CustomEvent) => {
    const event = (
      e.detail as { events: { kind: number; pubkey: string; tags: string[][] }[] } | undefined
    )?.events[0];
    setPublished(event && addressOf(event));
  };
  return (
    <section className="step str-card str-outlined" ref={section}>
      {draft && (
        <>
          <h3>3. Check it</h3>
          <Duplicates draft={draft} />
          {draft.venueNotFound && (
            <div className="str-message str-warning">
              OpenStreetMap doesn't know <strong>{draft.venueNotFound}</strong>, nor its address: in
              Location, paste its Google Maps link, or search a street nearby.
            </div>
          )}
          <Preview draft={draft} />
          <PerformerLinks draft={draft} />
          <PerformerHints draft={draft} />
        </>
      )}
      <h3>{draft ? '4. Correct and publish' : 'Fill in the gig'}</h3>
      <str-post
        ref={composer}
        // This page has its own AI step, which also looks up the venue and the artists
        no-ai-fill=""
        mode="compose"
        postType={GIG_MANIFEST.id}
        format={draft?.formatId}
        values={draft?.formData ?? saved?.prefill ?? EMPTY_FORM}
        draftId={saved?.draftId}
        drafts
        schedule
        uploadLater
        onstr-post-published={onPublished}
      />
      {published && (
        <p className="str-hint">
          Published{isDryRun() ? ' (test mode: not sent to relays)' : ''}:{' '}
          <a href={eventLink(published)}>open the gig</a>
        </p>
      )}
    </section>
  );
}
