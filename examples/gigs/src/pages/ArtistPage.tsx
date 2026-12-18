import { ARTIST_MANIFEST } from '../lib/manifests';
import { artistEditLink } from '../lib/routes';
import { ActionLink, PageActions } from './PageActions';

/**
 * A musician's wiki page: the artist post type drawn with the page (#698): their links as
 * players, their upcoming gigs (gigs linking the page or its profile links) and their photos and
 * videos, each with "Add"
 */
export function ArtistPage({ dTag }: { dTag: string }) {
  return (
    <>
      <PageActions>
        <ActionLink href={artistEditLink(dTag)}>Edit</ActionLink>
        <ActionLink href="#/artist-new">Add an artist</ActionLink>
      </PageActions>
      <str-wiki-view manifest={ARTIST_MANIFEST} entityId={dTag} />
    </>
  );
}
