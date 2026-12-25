# React and Next.js

`@stufftr/react` has the components as React components (they wrap the web components, so they look and work the same) and hooks to sign in, read and publish.

```bash
npm install @stufftr/react
```

React 18 or 19.
In Next.js, put them in a file with `'use client'`.

## A form and a feed

```tsx
import { NostrPostFeed, StrPost, useNostrAuth } from "@stufftr/react";

export default function App() {
  const { pubkey, login, logout, isLoading } = useNostrAuth();

  if (isLoading) return <p>Loading…</p>;
  if (!pubkey) return <button onClick={login}>Sign in</button>;

  return (
    <main>
      <button onClick={logout}>Sign out</button>
      <StrPost mode="compose" onPublished={(e) => console.log(e.detail.events)} />
      <NostrPostFeed authors={[pubkey]} kinds={[1]} limit={20} />
    </main>
  );
}
```

A field of another package (stars, a map, a date) loads when a post type uses it, once its stub is imported: `import '@stufftr/plugin-stars/stub'`.

## Components

`StrPost` wraps `<str-post>` (`@stufftr/web/render`): a post composed, edited or shown with its card, with the element's properties as props (`mode`, `postType`, `event`, `values`, `replyTo`, `format`, `space`, `schedule`, `drafts`, `draftId`, `uploadLater`, `interactionEvents`, `editable`, `hideParts`, `thread`, …) and its events as `onPublished`, `onQueued`, `onStatus`, `onEditRequest`, `onSuggestions` and `onStateChange` (each gets the DOM event). A prop left out on a later render gets the element's own value back: its class's default, as in `<str-render>` (`@stufftr/web/element-props`).

```tsx
import { StrPost } from "@stufftr/react";

<StrPost mode="compose" postType="30078:<pubkey>:stufftr:venue-review" onPublished={(e) => console.log(e.detail.events)} />
<StrPost mode="view" event={event} interactionEvents={replies} editable />
```

Every registered component has its wrapper in the same way: `StrDashboard` (`onStateChange`), `StrAggregate` (`onChange`), `StrRender` (`onStateChange`), `StrComposeLinked`, `StrSpecEditor` (`onSpecChange`), and the layout and controls `StrSplit` (`onResize`, `onCollapse`), `StrTabs` (`onSelect`), `StrMenu` (`onSelect`), `StrSection`, `StrGrid`, `StrDrawer` (`onToggle`, `onSelect`), `StrButton`, `StrCombo` (`onChange`), `StrDatePicker` (`onChange`) and `StrThemeEditor` (`onThemeChange`, `onKeepError`); `StrKeptData` is `@stufftr/ui`'s `<str-kept-data>` (where the user keeps their data: `items`, `onChange`), `StrKeptSettings` `@stufftr/local/web/keep`'s `<str-kept-settings>` (it with the user's choices).
A wrapper loads its element on first use (by its component id, `loadComponent`), sets its props as the element's properties (objects and arrays too), and keeps `className`, `slot`, `id`, `style` and `children` as React's.
`strComponent(tagName, componentIdOrLoader, events)` makes one for another element, e.g. a domain's.

### `NostrPostFeed`

Posts from relays, with the props of `<str-post-feed>` ([Feeds](/guide/posts.md#feeds)): `kinds`, `authors`, `tagFilters`, `limit`, `editable`, `hideMenu`, … 
With `onEditRequest`, its Edit button calls it instead of opening the inline editor:

```tsx
import { NostrPostFeed } from "@stufftr/react";

function EditableFeed({ pubkey }: { pubkey: string }) {
  const handleEdit = (event, dTag) => {
    console.log("Edit requested:", event.id, dTag);
    // Open your own editor here; the inline composer is suppressed when
    // onEditRequest is provided.
  };

  return (
    <NostrPostFeed
      authors={[pubkey]}
      kinds={[30023]}
      limit={20}
      editable
      onEditRequest={handleEdit}
    />
  );
}
```

### `NostrPostOutbox`

React wrapper for `<str-post-outbox>` (`@stufftr/local/web`): posts not published yet (drafts, timed posts, photos to upload later), kept in this browser.
Props: `outbox?`, `pubkey?` (default the signer's), `messages?`, `onEdit?(item)` (a draft to edit: `openDraft(item)` gives its `manifest`/`manifestRef`, `prefill`, `dTag` and `draftId`, for a `StrPost`'s `postType`, `values`, `dTag` and `draftId`), `dark?`.

## Hooks

| Hook | Gives |
| --- | --- |
| `useNostrAuth()` | `pubkey`, `isLoggedIn`, `isLoading`, `error`, `login()`, `logout()`, `checkAuth()`; signs in with the page's signer (`window.nostr`) |
| `useNostrEvents(options)` | `events`, `isLoading`, `error`, `refetch()`, `addEvent()`. Always give `kinds`, and give lists (`kinds`, `authors`, `relays`) as constants or from `useMemo`: a new list on each render loads again, without end |
| `useNostrPublish(options)` | `publish(values)` for a post type, `publishContent(text)` for a note, `isPublishing`, `error`, `refusal` |

### `useNostrPublish`

Publish a post of a manifest the way `<str-post>` does (`publishPost` of `@stufftr/posts`): the values checked, mapped into events under the post's d tag (an edit's `dTag`, else its template's), with the plugins' tags, within the post's `output` and the kind publishers' checks, the manifest's actions, then the signer.

Options: `publishPost`'s request without `post` and `values` (`dTag`, `format`, `manifestRef`, `extraTags`, `replyTo`, `output`, `confirmUnchecked`, …), and:

```typescript
{
  manifest?: NostrPostManifest;          // Default STANDARD_KIND1_POST_MANIFEST
  relays?: string[];                     // Relay URLs
  onSuccess?: (events: SignedEvent[]) => void;
  onError?: (error: Error) => void;
}
```

It returns:

```typescript
{
  // `more` overrides the options for this post (e.g. `dTag` of the post being edited)
  publish: (formData: Record<string, unknown>, more?: NostrPublishRequest) => Promise<SignedEvent[]>;
  publishContent: (content: string) => Promise<SignedEvent>; // Simple Kind 1
  isPublishing: boolean;
  error: string | null;
  refusal: PublishRefusal | null; // Field errors by id, and one for the post
}
```

A refused post throws an `Error` whose `refusal` holds the refusal (`refusalMessage(refusal)` is its message).



```tsx
import { useNostrPublish } from "@stufftr/react";

function CustomPublisher() {
  const { publish, isPublishing } = useNostrPublish({
    relays: ["wss://relay.damus.io", "wss://relay.primal.net"],
    onSuccess: () => alert("Published!"),
    onError: (err) => alert(`Error: ${err.message}`),
  });

  const handleSubmit = async (formData) => {
    await publish(formData);
  };

  return <button disabled={isPublishing}>Publish</button>;
}
```

## Next.js

```tsx
// app/page.tsx
"use client";

import { StrPost, useNostrAuth } from "@stufftr/react";

export default function Home() {
  const { pubkey, login } = useNostrAuth();
  return <main>{pubkey ? <StrPost mode="compose" /> : <button onClick={login}>Sign in</button>}</main>;
}
```

The [React](https://stufftr.org/kit/examples/react-demo/) and [Next.js](https://stufftr.org/kit/examples/nextjs-demo/) examples run these ([code](https://github.com/stufftr-org/kit/tree/main/examples/react-demo), [code](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo)); the [React README](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md) has the rest.
