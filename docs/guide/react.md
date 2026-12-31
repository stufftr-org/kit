# React and Next.js

`@stufftr/react` has the components as React components (they wrap the web components, so they look and work the same) and hooks to sign in, read and publish.

```bash
npm install @stufftr/react
```

The first release isn't on npm yet: until then, [use it from the repository](/guide/quickstart#from-the-repository).

## Components

<!--@include: ../../packages/react/README.md#components-->

## A form and your own posts

The feed's `ref` has `refresh()`; a new `key` gives an empty form after publishing, as a form keeps its values:

```tsx
import '@stufftr/ui/ui.css'; // for the classes of your own markup, like str-button
import { NostrPostFeed, type NostrPostFeedRef, StrPost, useNostrAuth } from '@stufftr/react';
import { useMemo, useRef, useState } from 'react';

const KINDS = [1];

export function MyPosts() {
  const { pubkey, login } = useNostrAuth();
  const feed = useRef<NostrPostFeedRef>(null);
  const [published, setPublished] = useState(0);
  const authors = useMemo(() => (pubkey ? [pubkey] : []), [pubkey]);
  if (!pubkey) {
    return <button type="button" className="str-button str-filled" onClick={login}>Sign in</button>;
  }
  const onPublished = () => {
    setPublished((count) => count + 1);
    void feed.current?.refresh?.();
  };
  return (
    <>
      <StrPost key={published} mode="compose" onPublished={onPublished} />
      <NostrPostFeed ref={feed} authors={authors} kinds={KINDS} limit={20} />
    </>
  );
}
```

`useNostrAuth` asks the signer for the public key when the page loads, so an extension may ask the reader before they press anything.
To try it without publishing, call `setDryRun(true)` (also from `@stufftr/react`): events are signed and shown in this browser only.

## Hooks

<!--@include: ../../packages/react/README.md#hooks-->

## Next.js

The components run in the browser: put them in a file with `'use client'`.

```tsx
// app/page.tsx
"use client";

import { StrPost, useNostrAuth } from "@stufftr/react";

export default function Home() {
  const { pubkey, login } = useNostrAuth();
  return <main>{pubkey ? <StrPost mode="compose" /> : <button onClick={login}>Sign in</button>}</main>;
}
```

The [React](https://stufftr.org/kit/examples/react-demo/) and [Next.js](https://stufftr.org/kit/examples/nextjs-demo/) examples run these ([code](https://github.com/stufftr-org/kit/tree/main/examples/react-demo), [code](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo)).
