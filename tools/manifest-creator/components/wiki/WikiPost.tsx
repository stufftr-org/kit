'use client';

import { type SignedEvent, StrPost } from '@stufftr/react';
import { type WikiEvent, type WikiPage, wikiPageOf } from '@stufftr/wiki';
import { useEffect, useState } from 'react';
import { styles } from './wikiPanelStyles';

/** Every author's version of a page and the one the wiki's resolver shows; null: none found */
export function useWikiPage(dTag: string | undefined): WikiPage | null | undefined {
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
  return page;
}

/** A page version shown by `StrPost` with the manifest's post type (#698, Q20) */
export function WikiPostView({
  postType,
  shown,
  events,
}: {
  postType: string;
  shown: WikiEvent;
  events?: WikiEvent[];
}) {
  return (
    <StrPost
      mode="view"
      postType={postType}
      events={(events ?? [shown]) as SignedEvent[]}
      shown={shown as SignedEvent}
    />
  );
}

/** A page by its d-tag, as the wiki shows it */
export function WikiPageView({ postType, dTag }: { postType: string; dTag: string }) {
  const page = useWikiPage(dTag);
  if (!page?.shown)
    return <p style={styles.status}>{page === undefined ? 'Loading…' : 'No page found.'}</p>;
  return <WikiPostView postType={postType} shown={page.shown} events={page.events} />;
}
