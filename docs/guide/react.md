# React and Next.js

`@stufftr/react` has the components as React components (they wrap the web components, so they look and work the same) and hooks to sign in, read and publish.

```bash
npm install @stufftr/react
```

## Components

<!--@include: ../../packages/react/README.md#components-->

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
