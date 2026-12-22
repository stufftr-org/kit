import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';
import { addToFormData, type WikiPage, wikiEventToManifestData, wikiPageOf } from '@stufftr/wiki';
import { useEffect, useMemo, useState } from 'react';
import { ARTIST_MANIFEST } from '../lib/manifests';
import { artistLink } from '../lib/routes';

type Published = CustomEvent<{ events?: { tags: string[][] }[] } | undefined>;

/** The page's d-tag from what `StrPost` published */
const publishedDTag = (e: Published) => {
  const event = e.detail?.events?.[0];
  return event ? dTagOf(event) : undefined;
};

/**
 * A new musician's page (with the `name` filled in when given), or editing one (`dTag`), with
 * `additions` added to it, e.g. links from a gig that the page doesn't have. Both are `StrPost`
 * drawing the artist post type (Q20 on #698): its slug check while composing, its versions while
 * editing
 */
export function ArtistComposer({
  name,
  dTag,
  additions,
}: {
  name?: string;
  dTag?: string;
  additions?: Record<string, unknown>;
}) {
  // Editing: every author's version of the page, and the one the wiki's resolver shows
  const [page, setPage] = useState<WikiPage | null>();
  useEffect(() => {
    if (!dTag) return;
    let current = true;
    setPage(undefined);
    wikiPageOf(dTag).then(
      (loaded) => current && setPage(loaded),
      () => current && setPage(null)
    );
    return () => {
      current = false;
    };
  }, [dTag]);
  const values = useMemo(() => {
    if (!dTag) return name ? { title: name } : undefined;
    const shown = page?.shown;
    const read = shown ? wikiEventToManifestData(shown, ARTIST_MANIFEST) : {};
    return additions ? addToFormData(read, additions) : read;
  }, [dTag, name, page, additions]);
  const onPublished = (e: Published) => {
    const published = dTag ?? publishedDTag(e);
    if (published) location.hash = artistLink(published);
  };
  const editing = dTag !== undefined;
  return (
    <>
      <h2>{editing ? 'Edit a musician' : 'Add an artist'}</h2>
      {additions && (
        <p className="str-hint">Links from the gig are added below: check them and publish.</p>
      )}
      {editing && !page?.shown ? (
        <p className="str-hint">{page === undefined ? 'Loading…' : 'No artist found.'}</p>
      ) : (
        <str-post-form
          mode={editing ? 'edit' : 'compose'}
          postType={ARTIST_MANIFEST.id}
          event={page?.shown as SignedEvent | undefined}
          values={values}
          onstr-post-published={onPublished}
        />
      )}
    </>
  );
}
