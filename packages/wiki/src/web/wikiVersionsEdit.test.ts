// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './wikiVersions';
import type { StrWikiVersions } from './wikiVersions';

describe('<str-wiki-versions> in edit mode (review 6471350205)', () => {
  it('"Edit from this version": the post edits it, the values the app gave cleared', () => {
    // An unregistered stand-in for the StrPost being edited
    const post = document.createElement('str-post-form') as HTMLElement & {
      event?: unknown;
      values?: unknown;
    };
    post.event = { id: 'newest' };
    post.values = { title: 'from the app' };
    const versions = document.createElement('str-wiki-versions') as StrWikiVersions;
    post.append(versions);
    document.body.append(post);
    const older = { id: 'older', kind: 30818, tags: [], content: '' };
    versions._editFrom(older as never);
    expect(post.event).toBe(older);
    expect(post.values).toBeUndefined();
    post.remove();
  });
});
