# Code examples

Whole examples to copy.
How each part works is on the page linked beside it.

## A post type from its fields

The examples below share this: a [post type](/guide/post-types) around its fields, each with its component and props.

```ts
// postType.ts
import type { Envelope, SpecElement } from '@stufftr/manifest/envelope';

/** A field's component and its props */
type Field = [type: string, props: Record<string, unknown>];

export function postType(id: string, name: string, kinds: number[], fields: Record<string, Field>): Envelope {
  const elements: Record<string, SpecElement> = {
    post: {
      type: 'StrPost',
      props: { publishFormats: [{ id: 'default', label: name, kinds, default: true }] },
      children: Object.keys(fields),
    },
  };
  for (const [key, [type, props]] of Object.entries(fields)) {
    elements[key] = { type, props: { type: 'string', ...props }, children: [] };
  }
  return {
    $schema: 'stufftr:manifest@0.1.0',
    id,
    version: '1.0.0',
    metadata: { name },
    body: [{ format: 'json-render@0.24', spec: { root: 'post', elements } }],
  };
}
```

## A review as two events

One form, two events: a note every Nostr app shows, and the place's data in a kind 30078 event for apps that know it.
Each field says where it goes with `mapTo`.

```ts
// placeReview.ts
import { postType } from './postType';

// `path`: where the value goes in the JSON of the event's content
const data = (path: string) => [{ kind: 30078, target: 'content', path }];

export const placeReview = postType('place-review-v1', 'Place review', [1, 30078], {
  text: ['StrMarkdown', { label: 'Review', required: true, mapTo: [{ kind: 1, target: 'content' }] }],
  rating: [
    'StrStars',
    {
      label: 'Rating',
      type: 'number',
      schema: { minimum: 1, maximum: 5 },
      required: true,
      mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
    },
  ],
  name: ['StrText', { label: 'Place', required: true, mapTo: data('place.name') }],
  cuisine: [
    'StrSelect',
    {
      label: 'Cuisine',
      type: 'enum',
      options: ['Italian', 'Japanese', 'Other'].map((value) => ({ value, label: value })),
      mapTo: data('place.cuisine'),
    },
  ],
});
```

What it publishes, without a form ([your own UI](/guide/headless)).
A form and `publishPost` make a `d` tag of their own for each new post; here you give one:

```ts
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import { placeReview } from './placeReview';

const result = coordinateEvents(
  builtInPost(placeReview), // throws when the manifest is wrong
  { text: 'Best pizza in town', rating: 5, name: "Mario's", cuisine: 'Italian' },
  // The place's event is addressable: another review with the same `dTag` replaces it
  { pubkey: '<your public key, hex>', dTag: 'place-review:marios' }
);
if (!result.success) throw new Error(result.error.map((e) => e.message).join('; '));
for (const { kind, content, tags } of result.data.events) console.log(kind, content, tags);
```

```json
[
  {
    "kind": 1,
    "content": "Best pizza in town",
    "tags": [["rating", "5"], ["L", "stufftr"], ["l", "place-review-v1", "stufftr"]]
  },
  {
    "kind": 30078,
    "content": "{\"place\":{\"name\":\"Mario's\",\"cuisine\":\"Italian\"}}",
    "tags": [
      ["d", "place-review:marios"],
      ["alt", "Place review: Best pizza in town; Rating: 5/5; Place: Mario's; Cuisine: Italian"],
      ["L", "stufftr"],
      ["l", "place-review-v1", "stufftr"]
    ]
  }
]
```

## An app: write, read and list articles

Three pages of a Next.js app with the App Router ([React and Next.js](/guide/react)).
The post type is registered once; the form and the feed name it by its id, and an article opens by its address.

```ts
// app/article.ts
import { registerEnvelope } from '@stufftr/manifest/envelopeRegistry';
import { postType } from './postType';

const tag = (tagName: string) => [{ kind: 30023, target: 'tag', tagName }];

export const article = postType('article-v1', 'Article', [30023], {
  title: ['StrText', { label: 'Title', required: true, mapTo: tag('title') }],
  summary: ['StrTextarea', { label: 'Summary', mapTo: tag('summary') }],
  content: ['StrMarkdown', { label: 'Text', required: true, mapTo: [{ kind: 30023, target: 'content' }] }],
  image: ['StrMedia', { label: 'Picture', type: 'string[]', schema: { maxItems: 1 }, mapTo: tag('image') }],
  topics: ['StrHashtag', { label: 'Topics', type: 'string[]', mapTo: tag('t') }],
});

registerEnvelope(article);
```

```tsx
// app/write/page.tsx
'use client';

import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-hashtag/stub';
import { StrPost, useNostrAuth } from '@stufftr/react';
import { useRouter } from 'next/navigation';
import { article } from '../article';

export default function Write() {
  const { pubkey, login, isLoading } = useNostrAuth();
  const router = useRouter();
  if (!pubkey) return isLoading ? null : <button onClick={login}>Sign in</button>;
  return (
    <StrPost
      mode="compose"
      postType={article.id}
      onPublished={({ detail }) => {
        const [event] = detail.events;
        const d = event.tags.find((tag: string[]) => tag[0] === 'd')?.[1] ?? '';
        router.push(`/read?address=${encodeURIComponent(`${event.kind}:${event.pubkey}:${d}`)}`);
      }}
    />
  );
}
```

```tsx
// app/read/page.tsx
'use client';

import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-hashtag/stub';
import { StrPost } from '@stufftr/react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { article } from '../article';

function Article() {
  const address = useSearchParams().get('address') ?? '';
  // With its comments and reactions, and "Edit" for its author
  return <StrPost mode="view" address={address} postType={article.id} thread />;
}

export default function Read() {
  return (
    <Suspense>
      <Article />
    </Suspense>
  );
}
```

```tsx
// app/page.tsx
'use client';

import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-hashtag/stub';
import { NostrPostFeed } from '@stufftr/react';
import { article } from './article';

const KINDS = [30023];

export default function Articles() {
  return <NostrPostFeed kinds={KINDS} limit={20} envelope={article} />;
}
```

## A form of your own

Your own inputs, in steps, published as `<str-post>` would: `useNostrPublish` checks the values, builds the events and asks the signer.

```tsx
import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import { useNostrPublish } from '@stufftr/react';
import { useState } from 'react';
import { placeReview } from './placeReview';

const post = builtInPost(placeReview);

export function ReviewInSteps() {
  const [step, setStep] = useState<'place' | 'review' | 'done'>('place');
  const [values, setValues] = useState({ name: '', text: '', rating: 5 });
  const { publish, isPublishing, error } = useNostrPublish({
    manifest: post,
    onSuccess: () => setStep('done'),
  });
  const set = (more: Partial<typeof values>) => setValues({ ...values, ...more });

  if (step === 'done') return <p>Published.</p>;
  if (step === 'place') {
    return (
      <form onSubmit={(e) => { e.preventDefault(); setStep('review'); }}>
        <label>Place <input required value={values.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <button type="submit">Next</button>
      </form>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); publish(values).catch(() => {}); /* shown below */ }}>
      <label>Review <textarea required value={values.text} onChange={(e) => set({ text: e.target.value })} /></label>
      <label>
        Stars
        <input type="number" min={1} max={5} value={values.rating} onChange={(e) => set({ rating: Number(e.target.value) })} />
      </label>
      <button type="button" onClick={() => setStep('place')}>Back</button>
      <button type="submit" disabled={isPublishing}>{isPublishing ? 'Publishing…' : 'Publish'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
```

To keep the kit's fields but publish yourself, or not at all, use [`StrPostFields`](/guide/react#components).

## More

- One post type in full, with a hidden field and a default: [Post types and other manifests](/guide/post-types#a-post-type)
- Values filled in by the page, fields locked: [Filling in and locking fields](/guide/posts#filling-in-and-locking-fields)
- Drafts and posts sent later: [Drafts, offline and sync](/guide/offline#posts-that-wait-the-outbox)
- A post type everyone can use: [Publishing it](/guide/post-types#publishing-it)
- Components put together without code: [Other manifests](/guide/post-types#other-manifests)
