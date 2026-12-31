import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import {
  asksForSomething,
  interactionFilters,
  manifestPostsFilter,
  resolveFeed,
} from './feedFilters';
import { applyReplyTargetToBundle, buildReply, buildReplyTags } from './replies';
import { buildReactionEvent, buildReplyTarget, buildThreads } from './threads';

const author = 'b'.repeat(64);

describe('manifestPostsFilter', () => {
  it("asks for the manifest's kinds, labelled with its id (#668)", () => {
    const manifest = { ...STANDARD_KIND1_POST_MANIFEST, linkManifest: true };
    expect(manifestPostsFilter(manifest, { authors: [author], limit: 5 })).toEqual({
      authors: [author],
      limit: 5,
      kinds: [1],
      '#l': [manifest.id],
    });
    // No label written: its kinds only
    expect(manifestPostsFilter({ ...manifest, linkManifest: false })).toEqual({ kinds: [1] });
  });
});

describe('resolveFeed', () => {
  it('asks for notes by default', async () => {
    expect((await resolveFeed({})).filters).toEqual([{ kinds: [1], limit: 20 }]);
    expect(asksForSomething({})).toBe(false);
    expect(asksForSomething({ limit: 5, tagFilters: { '#t': [] } })).toBe(false);
  });

  it('takes the element’s shorthand as one filter, `filters` instead of it', async () => {
    const shorthand = { authors: author, filterTags: '#t:punk', tagFilters: { '#g': ['u2fk'] } };
    const { filters, authors, matches } = await resolveFeed({ ...shorthand, kinds: [30023] });
    expect(filters).toEqual([
      { kinds: [30023], authors: [author], '#t': ['punk'], '#g': ['u2fk'], limit: 20 },
    ]);
    expect(authors).toEqual([author]);
    expect(matches({ kind: 1, tags: [], pubkey: author } as unknown as SignedEvent)).toBe(false);
    const either = await resolveFeed({
      ...shorthand,
      filters: [{ authors: [author] }, { '#t': ['ska'] }],
    });
    expect(either.filters.map((filter) => filter['#t'])).toEqual([undefined, ['ska']]);
    expect(either.authors).toBeUndefined();
  });

  it('leaves out answers to posts that aren’t in it, unless it wants them (#1100)', async () => {
    const note = (id: string, tags: string[][] = [], pubkey = author) =>
      ({ id, kind: 1, tags, pubkey, created_at: 1, content: '', sig: '' }) as SignedEvent;
    const answer = (id: string, root: string) => note(id, [['e', root, '', 'root']]);
    const events = [
      note('post'),
      answer('under the post', 'post'),
      answer('elsewhere', 'other'),
      // To an answer that is left out, tagged without markers
      note('under elsewhere', [['e', 'elsewhere']]),
      note('quote', [['q', 'other']]),
      note('mention', [['e', 'other', '', 'mention']]),
      note('of others', [], 'c'.repeat(64)),
    ];
    const shown = async (query: Parameters<typeof resolveFeed>[0]) =>
      (await resolveFeed(query)).posts(events).map(({ id }) => id);
    const own = ['post', 'under the post', 'quote', 'mention'];
    expect(await shown({ authors: author })).toEqual(own);
    expect(await shown({ authors: author, replies: true })).toEqual(
      events.slice(0, -1).map(({ id }) => id)
    );
    // Only the filter that asks for answers shows them
    const filters = [{ authors: [author] }, { '#e': ['other'] }];
    expect(await shown({ filters })).toEqual([
      'post',
      'under the post',
      'elsewhere',
      'under elsewhere',
      'quote',
      'mention',
    ]);
    expect(await shown({ within: { links: ['other'] } })).toEqual(['elsewhere', 'mention']);
    expect(await shown({ ids: ['elsewhere'] })).toEqual(['elsewhere']);
    // Notes that name each other end too
    const circle = [note('a', [['e', 'b']]), note('b', [['e', 'a']])];
    expect((await resolveFeed({})).posts(circle)).toEqual([]);
  });

  it('asks once per kind of link: posts linking any of them (#698)', async () => {
    const page = `30818:${author}:page`;
    const query = { filters: [{ '#t': 'punk' }], within: { links: [page, 'osm:node/42'] } };
    expect((await resolveFeed(query)).filters).toEqual([
      { kinds: [1], limit: 20, '#t': ['punk'], '#a': [page] },
      { kinds: [1], limit: 20, '#t': ['punk'], '#i': ['osm:node/42'] },
    ]);
  });
});

describe('comments on addressable events', () => {
  const sign = (e: Omit<SignedEvent, 'sig'>): SignedEvent => ({ ...e, sig: '' });
  const v1 = sign({
    id: '1'.repeat(64),
    kind: 31922,
    pubkey: author,
    created_at: 1,
    content: '',
    tags: [
      ['d', 'fest'],
      ['start', '2026-10-21'],
    ],
  });
  const v2 = sign({ ...v1, id: '2'.repeat(64), created_at: 2 });
  const address = `31922:${author}:fest`;

  it('comments on an addressable event are NIP-22 comments naming it by address', () => {
    const target = buildReplyTarget(v1);
    expect(target.rootAddress).toBe(address);
    const reply = buildReply(target);
    expect(reply?.kind).toBe(1111);
    expect(reply?.tags).toEqual([
      ['A', address],
      ['K', '31922'],
      ['P', author],
      ['a', address],
      ['e', v1.id, '', author],
      ['k', '31922'],
      ['p', author],
    ]);
  });

  it('a reply to a comment names the comment as parent', () => {
    const comment = sign({
      id: '3'.repeat(64),
      kind: 1111,
      pubkey: 'c'.repeat(64),
      created_at: 3,
      content: 'Nice',
      tags: buildReplyTags(buildReplyTarget(v1)),
    });
    const reply = buildReply(buildReplyTarget(comment, v1));
    expect(reply?.kind).toBe(1111);
    expect(reply?.tags).toEqual([
      ['A', address],
      ['K', '31922'],
      ['P', author],
      ['e', comment.id, '', comment.pubkey],
      ['k', '1111'],
      ['p', comment.pubkey],
    ]);
  });

  it('a bundle replying to an addressable event becomes a comment; to a note, a kind-1 reply', () => {
    const note = sign({ ...v1, id: '4'.repeat(64), kind: 1, tags: [] });
    const bundle = {
      events: [{ kind: 1, created_at: 5, content: 'Hi', tags: [], pubkey: '' }],
      manifest: STANDARD_KIND1_POST_MANIFEST,
    };
    expect(applyReplyTargetToBundle(bundle, buildReplyTarget(v1)).events[0]?.kind).toBe(1111);
    const toNote = applyReplyTargetToBundle(bundle, buildReplyTarget(note)).events[0];
    expect(toNote?.kind).toBe(1);
    expect(toNote?.tags).toEqual([
      ['e', note.id, '', 'root'],
      ['p', author],
    ]);
  });

  it('threads a comment on an earlier version under the current one', () => {
    const comment = sign({
      id: '3'.repeat(64),
      kind: 1111,
      pubkey: 'c'.repeat(64),
      created_at: 3,
      content: 'update:title:New',
      tags: buildReplyTags(buildReplyTarget(v1)),
    });
    const [thread] = buildThreads([v1, v2], [comment]);
    expect(thread?.root.id).toBe(v2.id);
    expect(thread?.replies.map((r) => r.id)).toEqual([comment.id]);
  });

  it('fetches comments and reactions by id and by address', () => {
    expect(interactionFilters([v2], { comments: true, reactions: true })).toEqual([
      { kinds: [1], '#e': [v2.id], limit: 50 },
      { kinds: [1111], '#A': [address], limit: 50 },
      { kinds: [7], '#e': [v2.id], limit: 50 },
      { kinds: [7], '#a': [address], limit: 50 },
    ]);
  });

  it('a reaction names the kind and, on an addressable event, its address (NIP-25)', () => {
    expect(buildReactionEvent(v1, '+', 'c'.repeat(64)).tags).toEqual([
      ['e', v1.id],
      ['p', author],
      ['a', address],
      ['k', '31922'],
    ]);
    const note = sign({ ...v1, id: '4'.repeat(64), kind: 1, tags: [] });
    expect(buildReactionEvent(note, '+', 'c'.repeat(64)).tags).toEqual([
      ['e', note.id],
      ['p', author],
      ['k', '1'],
    ]);
  });

  it('counts a reaction to an earlier version for the current one, once', () => {
    const like = sign({
      ...buildReactionEvent(v1, '+', 'c'.repeat(64)),
      id: '6'.repeat(64),
      pubkey: 'c'.repeat(64),
    });
    const [thread] = buildThreads([v1, v2], [like, like]);
    expect(thread?.root.id).toBe(v2.id);
    expect(thread?.reactions.map((r) => r.id)).toEqual([like.id]);
  });
});
