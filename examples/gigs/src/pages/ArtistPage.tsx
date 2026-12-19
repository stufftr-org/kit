import type { SignedEvent } from '@stufftr/signer';
import { type WikiPage, wikiPageOf } from '@stufftr/wiki';
import { useEffect, useState } from 'react';
import { ARTIST_MANIFEST } from '../lib/manifests';
import { artistEditLink } from '../lib/routes';
import { ActionLink, PageActions } from './PageActions';

/**
 * A musician's wiki page: `StrPost` drawing the artist post type with the page (#698): its header,
 * infobox fields, article, links and versions (the wiki's components), their upcoming gigs (gigs
 * linking the page or its profile links) and their photos and videos, each with "Add"
 */
export function ArtistPage({ dTag }: { dTag: string }) {
  // Every author's version of the page, and the one the wiki's resolver shows
  const [page, setPage] = useState<WikiPage | null>();
  useEffect(() => {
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

  return (
    <>
      <PageActions>
        <ActionLink href={artistEditLink(dTag)}>Edit</ActionLink>
        <ActionLink href="#/artist-new">Add an artist</ActionLink>
      </PageActions>
      {page?.shown ? (
        <str-post-form
          mode="view"
          postType={ARTIST_MANIFEST.id}
          events={page.events as SignedEvent[]}
          shown={page.shown as SignedEvent}
        />
      ) : (
        <p className="str-hint">{page === undefined ? 'Loading…' : 'No artist found.'}</p>
      )}
    </>
  );
}
