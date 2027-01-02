/**
 * Sample events for the live examples of components that read events by address (#872): a
 * calendar event, a calendar, an article, wiki pages, a list, a page, a post type with its posts and a chat channel. They're
 * signed here, when the site is built, with keys made for the docs (nobody publishes with them),
 * and the examples read them through a read source (`addReadSource`) instead of relays: nothing
 * is sent, nothing goes into test mode's log, and they can't disappear from relays.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { finalizeEvent, getPublicKey } from 'nostr-tools/pure';

/** A docs key: the same on every build, so the examples' addresses stay the same */
const key = (name) => createHash('sha256').update(`stufftr docs: ${name}`).digest();
const AUTHOR = key('sample author');
const EDITOR = key('sample editor');
/** The examples' addresses name this author (`docs/components/examples/*.json`) */
const SAMPLE_PUBKEY = getPublicKey(AUTHOR);

/** 2026-01-01, so the samples don't change between builds but for their signatures */
const T = 1767225600;
const DAY = 86400;

const sign = (secret, kind, tags, content = '', at = T) =>
  finalizeEvent({ kind, created_at: at, tags, content }, secret);

const address = (event) =>
  `${event.kind}:${event.pubkey}:${event.tags.find((t) => t[0] === 'd')?.[1] ?? ''}`;

/** A NIP-22 comment on an addressable event */
const comment = (secret, root, content, at) =>
  sign(
    secret,
    1111,
    [
      ['A', address(root)],
      ['K', String(root.kind)],
      ['P', root.pubkey],
      ['a', address(root)],
      ['k', String(root.kind)],
      ['p', root.pubkey],
    ],
    content,
    at
  );

const manifestFile = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../../tools/manifest-creator/lib/manifests/${name}.json`, import.meta.url)
    )
  );

/** A manifest or page as its event, signed by the sample author */
const envelopeEvent = (envelope) => {
  const { kind, tags, content } = envelopeToEvent(envelope, SAMPLE_PUBKEY);
  return sign(AUTHOR, kind, tags, content);
};

function build() {
  const gig = sign(
    AUTHOR,
    31923,
    [
      ['d', 'new-year-gig'],
      ['title', 'New Year gig'],
      ['start', String(T + 30 * DAY + 20 * 3600)],
      ['end', String(T + 30 * DAY + 23 * 3600)],
      ['D', String(Math.floor((T + 30 * DAY + 20 * 3600) / DAY))],
      ['location', 'The Old Hall'],
      ['t', 'music'],
    ],
    'Three bands, doors at eight.'
  );
  const article = sign(
    AUTHOR,
    30023,
    [
      ['d', 'hello-world'],
      ['title', 'Hello, world'],
      ['summary', 'A first article, to show how one looks.'],
      ['published_at', String(T)],
      ['t', 'example'],
    ],
    '## A heading\n\nArticles are long posts in Markdown (NIP-23), with **bold**, *italics* and [links](https://nostr.com).\n\n- A list\n- of two items'
  );
  const wiki = sign(
    AUTHOR,
    30818,
    [
      ['d', 'bitcoin'],
      ['title', 'Bitcoin'],
      ['r', 'https://bitcoin.org'],
      ['source', 'The Bitcoin white paper'],
    ],
    'Bitcoin is a peer-to-peer electronic cash system. See also [[Lightning Network]] and [[Nostr]].'
  );
  const wikiEdit = sign(
    EDITOR,
    30818,
    [
      ['d', 'bitcoin'],
      ['title', 'Bitcoin'],
      ['r', 'https://bitcoin.org'],
      ['source', 'The Bitcoin white paper'],
      ['a', address(wiki), '', 'fork'],
    ],
    'Bitcoin is a peer-to-peer electronic cash system, started in 2009. See also [[Lightning Network]].',
    T + DAY
  );
  const linking = sign(
    EDITOR,
    30818,
    [
      ['d', 'lightning-network'],
      ['title', 'Lightning Network'],
    ],
    'Payments on top of [[Bitcoin]].',
    T + DAY
  );
  // A venue's page and two beer pages linking it, for the list of a page's entities (StrEntities)
  const venue = sign(
    AUTHOR,
    30818,
    [
      ['d', 'old-hall-venue'],
      ['title', 'The Old Hall (Venue)'],
    ],
    'A music hall with a bar.'
  );
  const beers = [
    ['house-pilsner-beer', 'House Pilsner (Beer)'],
    ['dark-stout-beer', 'Dark Stout (Beer)'],
  ].map(([d, title]) =>
    sign(
      AUTHOR,
      30818,
      [
        ['d', d],
        ['title', title],
        ['a', address(venue)],
      ],
      'On tap at The Old Hall.'
    )
  );
  // A public channel (NIP-28) and its messages, for a chat (StrChat)
  const channel = sign(
    AUTHOR,
    40,
    [],
    JSON.stringify({ name: 'Docs lounge', about: 'A sample channel of the docs', picture: '' })
  );
  const said = [
    [AUTHOR, 'Welcome to the lounge!'],
    [EDITOR, 'Hi! Is the gig on Saturday?'],
    [AUTHOR, 'Yes, doors at eight.'],
  ].map(([secret, text], i) =>
    sign(secret, 42, [['e', channel.id, '', 'root']], text, T + (i + 1) * 3600)
  );
  const list = sign(
    AUTHOR,
    30003,
    [
      ['d', 'favourites'],
      ['title', 'Favourites'],
      ['a', address(article)],
      ['a', address(gig)],
    ],
    '',
    T + 2 * DAY
  );
  // A calendar, and an event somebody its owner follows suggests for it (StrCalendarSuggestions)
  const calendar = sign(
    AUTHOR,
    31924,
    [
      ['d', 'music-nights'],
      ['title', 'Music nights'],
    ],
    ''
  );
  const follows = sign(AUTHOR, 3, [['p', getPublicKey(EDITOR)]]);
  const suggested = `add:events:nostr:${encodeNaddr(address(gig))}\nWould fit here.`;
  const page = envelopeEvent({
    $schema: 'stufftr:manifest@0.1.0',
    id: 'example-page',
    version: '1.0.0',
    metadata: { name: 'Example page' },
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'page',
          elements: {
            page: { type: 'StrSection', props: { label: 'A published page' }, children: ['open'] },
            open: {
              type: 'StrButton',
              props: { label: 'A button on it', variant: 'outlined' },
              children: [],
            },
          },
        },
      },
    ],
  });
  const reviewType = envelopeEvent(manifestFile('venueReviewV1'));
  const reviews = [5, 4, 4].map((stars, i) =>
    sign(
      i === 1 ? EDITOR : AUTHOR,
      1,
      [
        ['rating', String(stars)],
        ['L', 'stufftr'],
        ['l', 'venue-review-v1', 'stufftr'],
      ],
      ['Great coffee.', 'Nice, but loud.', 'Good place to work.'][i],
      T + i * DAY
    )
  );
  return [
    gig,
    comment(EDITOR, gig, 'See you there!', T + DAY),
    article,
    comment(EDITOR, article, 'Nice start.', T + DAY),
    wiki,
    wikiEdit,
    linking,
    venue,
    ...beers,
    channel,
    ...said,
    list,
    calendar,
    follows,
    comment(EDITOR, calendar, suggested, T + DAY),
    page,
    reviewType,
    ...reviews,
  ];
}

let built;
/** The sample events, signed once per build */
export const sampleEvents = () => {
  built ??= build();
  return built;
};
