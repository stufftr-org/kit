# stufftr Examples

This document provides comprehensive examples for using stufftr across different packages and use cases.

## Table of Contents

1. [Core Package Examples](#core-package-examples)
2. [Web Components Examples](#web-components-examples)
3. [React Package Examples](#react-package-examples)
4. [Complete Application Examples](#complete-application-examples)

---

## Core Package Examples

The `@stufftr/manifest` package provides headless logic for manifest-driven event coordination.

A manifest is an envelope around a json-render spec ([MANIFEST.md](./MANIFEST.md#the-envelope)): a `StrPost` at its root, with its fields as children, each an element whose type is its component (`StrText`, `StrStars`, …).
`builtInPost(envelope)` (`@stufftr/manifest/envelopeLoader`) gives the post headless code and the elements read; it throws when the envelope doesn't load.

### Example 1: Simple Post (Kind 1)

The simplest use case - creating a basic text post.

```typescript
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import type { Envelope } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

// Define manifest
const simplePostEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "simple-post-v1",
  version: "1.0.0",
  metadata: { name: "Simple post" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
            children: ["content"],
          },
          content: {
            type: "StrTextarea",
            props: { label: "Post", type: "string", mapTo: [{ kind: 1, target: "content" }], required: true },
            children: [],
          },
        },
      },
    },
  ],
};

// Load it: the post, checked (throws when it doesn't load)
const simplePostManifest = builtInPost(simplePostEnvelope);

// Create post
const formData = {
  content: "Hello, Nostr! This is my first post using stufftr.",
};

const result = coordinateEvents(simplePostManifest, formData, {
  pubkey: "your-public-key-hex",
  createdAt: Math.floor(Date.now() / 1000),
});

if (result.success) {
  const { events } = result.data;
  console.log("Generated event:", events[0]);
  // Sign and publish this event...
}
```

### Example 2: Restaurant Review

A complete example showing how to create a restaurant review that splits data across Kind 1 (social) and Kind 30078 (structured data).

```typescript
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const restaurantReviewEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "restaurant-review-v1",
  version: "1.0.0",
  metadata: { name: "Restaurant review" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1, 30078], default: true }] },
            children: ["reviewText", "rating", "venueName", "venueAddress", "location", "cuisine"],
          },
          reviewText: field("StrMarkdown", {
            label: "Review",
            type: "string",
            mapTo: [{ kind: 1, target: "content" }],
            required: true,
          }),
          rating: field("StrStars", {
            label: "Rating",
            type: "number",
            schema: { minimum: 1, maximum: 5 },
            mapTo: [{ kind: 1, target: "tag", tagName: "r" }],
            required: true,
          }),
          venueName: field("StrText", {
            label: "Venue",
            type: "string",
            mapTo: [{ kind: 30078, target: "content", path: "venue.name" }],
            required: true,
          }),
          venueAddress: field("StrText", {
            label: "Address",
            type: "string",
            mapTo: [{ kind: 30078, target: "content", path: "venue.address" }],
          }),
          location: field("StrGeo", {
            label: "Location",
            type: "geo",
            mapTo: [{ kind: 30078, target: "content", path: "venue.location" }],
          }),
          cuisine: field("StrSelect", {
            label: "Cuisine",
            type: "enum",
            options: ["Italian", "Japanese", "Mexican", "American", "French", "Other"].map((c) => ({ value: c, label: c })),
            mapTo: [{ kind: 30078, target: "content", path: "venue.cuisine" }],
          }),
        },
      },
    },
  ],
};
const restaurantReviewManifest = builtInPost(restaurantReviewEnvelope);

// Usage
const formData = {
  reviewText: "# Amazing Pizza!\n\nBest pizza in town. The crust was perfect!",
  rating: 5,
  venueName: "Mario's Pizzeria",
  venueAddress: "123 Main St, New York, NY",
  location: { lat: 40.7128, lon: -74.006 },
  cuisine: "Italian",
};

const result = coordinateEvents(restaurantReviewManifest, formData, {
  pubkey: "your-public-key-hex",
  createdAt: Math.floor(Date.now() / 1000),
});

if (result.success) {
  const { events } = result.data;
  // events[0]: Kind 1 with review text + rating tag
  // events[1]: Kind 30078 with structured venue data
  console.log("Kind 1 event:", events[0]);
  console.log("Kind 30078 event:", events[1]);
}
```

### Example 3: Long-Form Article (Kind 30023)

```typescript
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const articleEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "article-v1",
  version: "1.0.0",
  metadata: { name: "Article" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [30023], default: true }] },
            children: ["title", "summary", "content", "coverImage", "publishedAt"],
          },
          title: field("StrText", {
            label: "Title",
            type: "string",
            mapTo: [{ kind: 30023, target: "tag", tagName: "title" }],
            required: true,
          }),
          summary: field("StrTextarea", {
            label: "Summary",
            type: "string",
            mapTo: [{ kind: 30023, target: "tag", tagName: "summary" }],
          }),
          content: field("StrMarkdown", {
            label: "Text",
            type: "string",
            mapTo: [{ kind: 30023, target: "content" }],
            required: true,
          }),
          coverImage: field("StrMedia", {
            label: "Cover image",
            type: "string[]",
            schema: { maxItems: 1 },
            mapTo: [{ kind: 30023, target: "tag", tagName: "image" }],
          }),
          // Left empty: the time of the first publishing
          publishedAt: field("StrDate", {
            label: "Published",
            type: "date",
            precision: "time",
            defaultNow: true,
            mapTo: [{ kind: 30023, target: "tag", tagName: "published_at" }],
          }),
        },
      },
    },
  ],
};
const articleManifest = builtInPost(articleEnvelope);
```

---

## Web Components Examples

The `@stufftr/web` package provides framework-independent Web Components.

Built-in plugins are lazy-loaded when a manifest uses them, so manifests using `StrMedia`, `StrHashtag`, `StrReference`, `StrStars`, `StrGeo`, `StrVenue`, `StrMarkdown`, or `StrList` work without separate plugin imports and stay SSR-safe.

### Example 1: Basic Composer in HTML

````html
<!DOCTYPE html>
<html lang="en">
  ## PWA Web Share Target Example This repository includes a small PWA example
  that demonstrates using the Web Share Target API with stufftr's CDN
  bundle. The example registers a share target, receives shared text/files, and
  forwards the payload into a `str-post-composer` instance (you can save a
  manifest id or paste manifest JSON which will be stored locally and used by
  the composer). Run locally: ```bash npx serve examples/pwa-share -l 8080 #
  open http://localhost:8080/examples/pwa-share/ ``` The example also
  demonstrates signing in with
  [nostr-shard-signer](https://github.com/saintego/nostr-shard-signer), which
  provides the `window.nostr` signer the composer uses.
  <head>
    <meta charset="UTF-8" />
    <title>Nostr Post Demo</title>
  </head>
  <body>
    <h1>Create a Post</h1>
    <str-post-composer></str-post-composer>

    <h1>View Posts</h1>
    <str-post-feed kinds="[1]" limit="10"></str-post-feed>

    <script type="module">
      import "@stufftr/web";

      const composer = document.querySelector("str-post-composer");

      // Listen for published events
      composer.addEventListener("str-post-submit", (e) => {
        console.log("Published events:", e.detail.events);
        alert("Post published successfully!");
      });

      // Listen for errors
      composer.addEventListener("str-post-error", (e) => {
        console.error("Error:", e.detail.error);
        alert("Error: " + e.detail.error);
      });
    </script>
  </body>
</html>

### Example: Using `manifestRef` (NIP-78 `a` tag) You can point a composer or
feed at a manifest stored on Nostr by providing an `a`-tag-style manifest
reference. ```html
<!-- a manifestRef is the NIP-01 `a` tag: <kind>:<pubkey>:<d-tag> -->
<str-post-composer
  manifest-ref="30078:abcdef...:stufftr:my-manifest-id"
></str-post-composer>

<str-post-feed
  manifest-ref="30078:abcdef...:stufftr:my-manifest-id"
  kinds="[1]"
  limit="10"
></str-post-feed>
````

Or set it from JavaScript:

```js
import "@stufftr/web";

const composer = document.querySelector("str-post-composer");
composer.manifestRef = "30078:abcdef...:stufftr:my-manifest-id";

const feed = document.querySelector("str-post-feed");
feed.manifestRef = "30078:abcdef...:stufftr:my-manifest-id";
```

When a `manifestRef` is provided the components will fetch the manifest (once, centrally cached) and use it to render fields and plugins.
Pass `relays` if you want to override relay list.

### Example 2: Composer with Custom Theme

```html
<style>
  /* The design tokens of @stufftr/ui: see packages/ui/README.md */
  :root {
    --str-color-primary: #8b5cf6;
    --str-radius: 12px;
  }
</style>
<str-post-composer id="my-composer"></str-post-composer>

<script type="module">
  import "@stufftr/web";
  import { builtInPost } from "https://stufftr-org.github.io/kit/stufftr.js";

  const composer = document.getElementById("my-composer");

  // Set manifest programmatically: the composer takes the envelope's post
  const envelope = {
    $schema: "stufftr:manifest@0.1.0",
    id: "custom-post-v1",
    version: "1.0.0",
    metadata: { name: "Post" },
    body: [
      {
        format: "json-render@0.24",
        spec: {
          root: "post",
          elements: {
            post: {
              type: "StrPost",
              props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
              children: ["content"],
            },
            content: {
              type: "StrTextarea",
              props: { type: "string", mapTo: [{ kind: 1, target: "content" }], required: true },
              children: [],
            },
          },
        },
      },
    ],
  };

  composer.manifest = builtInPost(envelope);
</script>
```

### Example 3: Feed Component

```html
<!-- Show posts from specific authors -->
<str-post-feed
  authors='["pubkey1", "pubkey2"]'
  kinds="[1]"
  limit="20"
></str-post-feed>

<!-- Show posts with specific hashtags -->
<str-post-feed
  kinds="[1]"
  tags='{"t": ["nostr", "bitcoin"]}'
  limit="10"
></str-post-feed>

<script type="module">
  import "@stufftr/web";

  const feed = document.querySelector("str-post-feed");

  // Listen for events loaded
  feed.addEventListener("nostr-feed-loaded", (e) => {
    console.log("Loaded events:", e.detail.events);
  });
</script>
```

### Example 3b: Feed with standard comments/reactions

```html
<str-post-feed
  authors='["your-pubkey-hex"]'
  kinds="[1]"
  limit="20"
  comments-enabled
  reactions-enabled
></str-post-feed>
```

Notes:

- Comments default to `STANDARD_KIND1_POST_MANIFEST` unless `commentManifest` is provided.
- Reaction chips show who reacted when kind 0 profile metadata is available.

### Example 4: View Single Event

```html
<str-post-view
  id="event-viewer"
  show-tags="true"
  show-kind="true"
></str-post-view>

<script type="module">
  import "@stufftr/web";

  const viewer = document.getElementById("event-viewer");

  // Set event to display
  viewer.event = {
    id: "event-id-hex",
    kind: 1,
    pubkey: "author-pubkey-hex",
    created_at: 1703865600,
    tags: [["t", "nostr"]],
    content: "Hello, Nostr!",
    sig: "signature-hex",
  };

  // Technical metadata is hidden by default.
  // Turn on manifest/debug visibility when needed:
  viewer.showKind = true;
  viewer.showTags = true;
</script>
```

### Example 5: Composer reply context panel

```html
<str-post-composer
  auto-publish
  show-reply-target
  editable-reply-target
  reply-to-event-id="<parent-event-id>"
  reply-to-pubkey="<parent-pubkey>"
  root-event-id="<root-event-id>"
  root-pubkey="<root-pubkey>"
></str-post-composer>
```

When no `manifest` is set, composer defaults to `STANDARD_KIND1_POST_MANIFEST`.

---

## React Package Examples

The `@stufftr/react` package provides React hooks and components.

### Example 1: Basic Authentication and Posting

```tsx
import { NostrPostComposer, useNostrAuth } from "@stufftr/react";

function App() {
  const { pubkey, login, logout, isLoading } = useNostrAuth();

  if (isLoading) {
    return <div>Connecting to Nostr...</div>;
  }

  return (
    <div>
      <h1>My Nostr App</h1>

      {!pubkey ? (
        <button onClick={login}>Login with Nostr</button>
      ) : (
        <>
          <p>Connected as: {pubkey.slice(0, 8)}...</p>
          <button onClick={logout}>Logout</button>

          <NostrPostComposer
            pubkey={pubkey}
            onPublish={(events) => {
              console.log("Published:", events);
              alert("Post published successfully!");
            }}
            onError={(error) => {
              console.error("Error:", error);
              alert("Error: " + error);
            }}
          />
        </>
      )}
    </div>
  );
}

export default App;
```

### Example 2: Feed with Custom Manifest

```tsx
import { NostrPostFeed, NostrPostComposer } from "@stufftr/react";
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const blogEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "blog-post-v1",
  version: "1.0.0",
  metadata: { name: "Blog post" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
            children: ["title", "content"],
          },
          title: field("StrText", {
            label: "Title",
            type: "string",
            mapTo: [{ kind: 1, target: "tag", tagName: "title" }],
            required: true,
          }),
          content: field("StrMarkdown", {
            label: "Text",
            type: "string",
            mapTo: [{ kind: 1, target: "content" }],
            required: true,
          }),
        },
      },
    },
  ],
};
// The components take the post
const customManifest = builtInPost(blogEnvelope);

function BlogApp({ pubkey }: { pubkey: string }) {
  return (
    <div>
      <section>
        <h2>Create Blog Post</h2>
        <NostrPostComposer pubkey={pubkey} manifest={customManifest} />
      </section>

      <section>
        <h2>Your Blog Posts</h2>
        <NostrPostFeed
          authors={[pubkey]}
          kinds={[1]}
          limit={20}
          manifest={customManifest}
        />
      </section>
    </div>
  );
}
```

### Example 3: Custom Styling

```tsx
import { NostrPostComposer } from "@stufftr/react";

// Colors, type and shape come from the --str-* tokens: set them in your CSS
// (:root { --str-color-primary: #8b5cf6; --str-radius: 12px; })
function StyledComposer({ pubkey }: { pubkey: string }) {
  return (
    <NostrPostComposer
      pubkey={pubkey}
      style={{
        maxWidth: "600px",
        margin: "0 auto",
        padding: "20px",
      }}
    />
  );
}
```

### Example 4: Using Hooks Directly

```tsx
import { useNostrAuth, useNostrSigner } from "@stufftr/react";
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { STANDARD_KIND1_POST_MANIFEST } from "@stufftr/manifest/standardPost";

function CustomPostForm() {
  const { pubkey } = useNostrAuth();
  const { signEvent, publishEvent } = useNostrSigner();
  const [content, setContent] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubkey) return;

    setIsPublishing(true);

    try {
      // Create unsigned event, with the standard kind 1 post type
      const manifest = STANDARD_KIND1_POST_MANIFEST;

      const result = coordinateEvents(
        manifest,
        { content },
        {
          pubkey,
          createdAt: Math.floor(Date.now() / 1000),
        },
      );

      if (!result.success) {
        throw new Error(result.error);
      }

      // Sign and publish
      const signedEvent = await signEvent(result.data.events[0]);
      await publishEvent(signedEvent);

      alert("Post published!");
      setContent("");
    } catch (error) {
      console.error("Error publishing:", error);
      alert("Failed to publish post");
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="What's on your mind?"
        disabled={isPublishing}
      />
      <button type="submit" disabled={!pubkey || isPublishing}>
        {isPublishing ? "Publishing..." : "Publish"}
      </button>
    </form>
  );
}
```

---

## Complete Application Examples

### Example 1: Review Platform

```tsx
// ReviewApp.tsx
import { useState } from "react";
import {
  NostrPostComposer,
  NostrPostFeed,
  useNostrAuth,
} from "@stufftr/react";
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const reviewEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "product-review-v1",
  version: "1.0.0",
  metadata: { name: "Product review" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1, 30078], default: true }] },
            children: ["reviewText", "rating", "productName"],
          },
          reviewText: field("StrMarkdown", {
            label: "Review",
            type: "string",
            mapTo: [{ kind: 1, target: "content" }],
            required: true,
          }),
          rating: field("StrStars", {
            label: "Rating",
            type: "number",
            schema: { minimum: 1, maximum: 5 },
            mapTo: [{ kind: 1, target: "tag", tagName: "r" }],
            required: true,
          }),
          productName: field("StrText", {
            label: "Product",
            type: "string",
            mapTo: [{ kind: 30078, target: "content", path: "product.name" }],
            required: true,
          }),
        },
      },
    },
  ],
};
const reviewManifest = builtInPost(reviewEnvelope);

export function ReviewApp() {
  const { pubkey, login, logout } = useNostrAuth();
  const [view, setView] = useState<"create" | "browse">("browse");

  if (!pubkey) {
    return (
      <div className="login-screen">
        <h1>Product Review Platform</h1>
        <button onClick={login}>Login with Nostr</button>
      </div>
    );
  }

  return (
    <div className="app">
      <header>
        <h1>Product Reviews</h1>
        <nav>
          <button onClick={() => setView("browse")}>Browse</button>
          <button onClick={() => setView("create")}>Create Review</button>
          <button onClick={logout}>Logout</button>
        </nav>
      </header>

      <main>
        {view === "create" ? (
          <NostrPostComposer
            pubkey={pubkey}
            manifest={reviewManifest}
            onPublish={() => {
              alert("Review published!");
              setView("browse");
            }}
          />
        ) : (
          <NostrPostFeed
            kinds={[1, 30078]}
            limit={50}
            manifest={reviewManifest}
          />
        )}
      </main>
    </div>
  );
}
```

### Example 2: Multi-Manifest App

```tsx
// App.tsx
import { useState } from "react";
import { NostrPostComposer, useNostrAuth } from "@stufftr/react";
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";
import type { NostrPostManifest } from "@stufftr/manifest/types";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

// An envelope of one body whose StrPost has these props and fields
const postType = (
  id: string,
  name: string,
  postProps: Record<string, unknown>,
  fields: Record<string, SpecElement>,
): Envelope => ({
  $schema: "stufftr:manifest@0.1.0",
  id,
  version: "1.0.0",
  metadata: { name },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: { type: "StrPost", props: postProps, children: Object.keys(fields) },
          ...fields,
        },
      },
    },
  ],
});

const manifests: Record<string, NostrPostManifest> = {
  simplePost: builtInPost(
    postType("simple-post-v1", "Simple post", { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] }, {
      content: field("StrTextarea", { type: "string", mapTo: [{ kind: 1, target: "content" }], required: true }),
    }),
  ),
  article: builtInPost(
    postType("article-v1", "Article", { publishFormats: [{ id: "default", label: "Default", kinds: [30023], default: true }] }, {
      title: field("StrText", {
        label: "Title",
        type: "string",
        mapTo: [{ kind: 30023, target: "tag", tagName: "title" }],
        required: true,
      }),
      content: field("StrMarkdown", {
        label: "Text",
        type: "string",
        mapTo: [{ kind: 30023, target: "content" }],
        required: true,
      }),
    }),
  ),
};

export function App() {
  const { pubkey, login } = useNostrAuth();
  const [selectedManifest, setSelectedManifest] = useState("simplePost");

  if (!pubkey) {
    return <button onClick={login}>Login</button>;
  }

  return (
    <div>
      <select
        value={selectedManifest}
        onChange={(e) => setSelectedManifest(e.target.value)}
      >
        <option value="simplePost">Simple Post</option>
        <option value="article">Article</option>
      </select>

      <NostrPostComposer
        pubkey={pubkey}
        manifest={manifests[selectedManifest]}
      />
    </div>
  );
}
```

---

## Utility Functions Examples

```typescript
// 3. Coordinate events
const result = coordinateEvents(restaurantReviewManifest, formData, {
pubkey: "YOUR_PUBLIC_KEY_HERE",
createdAt: Math.floor(Date.now() / 1000),
});

if (!result.success) {
console.error("Validation errors:", result.error);
process.exit(1);
}

// 4. Get the event bundle
const { events } = result.data;

console.log("Generated Events:");
console.log(JSON.stringify(events, null, 2));

// Events[0] - Kind 1 (Social note)
// {
// "kind": 1,
// "created_at": 1703865600,
// "tags": [["r", "5"]],
// "content": "# Amazing Pizza!\n\nBest pizza in town. The crust was perfect!",
// "pubkey": "YOUR_PUBLIC_KEY_HERE"
// }

// Events[1] - Kind 30078 (Structured data)
// {
// "kind": 30078,
// "created_at": 1703865600,
// "tags": [],
// "content": "{\"venue\":{\"name\":\"Mario's Pizzeria\",\"address\":\"123 Main St, New York, NY\",\"location\":{\"lat\":40.7128,\"lon\":-74.006},\"cuisine\":\"Italian\"}}",
// "pubkey": "YOUR_PUBLIC_KEY_HERE"
// }

// 5. Sign and publish (using your preferred Nostr library)
// const signedEvents = await signEvents(events, privateKey);
// await publishEvents(signedEvents, relays);
```

## Example 2: Simple Article

A simpler example using just Kind 30023 (long-form content).

### Manifest

```typescript
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

export const articleEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "article-v1",
  version: "1.0.0",
  metadata: {
    name: "Article",
    description: "Long-form content using NIP-23",
    author: "stufftr",
    tags: ["article", "blog", "writing"],
  },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [30023], default: true }] },
            children: ["title", "summary", "content", "coverImage"],
          },
          title: field("StrText", {
            label: "Title",
            type: "string",
            mapTo: [{ kind: 30023, target: "tag", tagName: "title" }],
            required: true,
          }),
          summary: field("StrTextarea", {
            label: "Summary",
            type: "string",
            mapTo: [{ kind: 30023, target: "tag", tagName: "summary" }],
          }),
          content: field("StrMarkdown", {
            label: "Text",
            type: "string",
            mapTo: [{ kind: 30023, target: "content" }],
            required: true,
          }),
          coverImage: field("StrMedia", {
            label: "Cover image",
            type: "string[]",
            schema: { maxItems: 1 },
            mapTo: [{ kind: 30023, target: "tag", tagName: "image" }],
          }),
        },
      },
    },
  ],
};
export const articleManifest = builtInPost(articleEnvelope);
```

### Usage

```typescript
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { articleManifest } from "./article-manifest";

const formData = {
  title: "My First Nostr Article",
  summary: "An introduction to structured content on Nostr",
  content: "# Introduction\n\nThis is my first article using stufftr...",
  coverImage: ["https://example.com/cover.jpg"],
};

const result = coordinateEvents(articleManifest, formData);

if (result.success) {
  console.log("Article event:", result.data.events[0]);
}
```

## Example 3: Venue/Location

A manifest for storing venue information (restaurants, cafes, etc.).

```typescript
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });
const content = (path: string) => [{ kind: 30078, target: "content", path }];

export const venueEnvelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "venue-v1",
  version: "1.0.0",
  metadata: {
    name: "Venue",
    description: "Structured venue/location data",
    author: "stufftr",
    tags: ["venue", "location", "poi"],
  },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [30078], default: true }] },
            children: ["name", "description", "category", "address", "city", "country", "location", "website", "phone"],
          },
          name: field("StrText", { label: "Name", type: "string", mapTo: content("name"), required: true }),
          description: field("StrTextarea", { label: "Description", type: "string", mapTo: content("description") }),
          category: field("StrSelect", {
            label: "Category",
            type: "enum",
            options: ["Restaurant", "Cafe", "Bar", "Shop", "Park", "Museum", "Other"].map((c) => ({ value: c, label: c })),
            mapTo: content("category"),
            required: true,
          }),
          address: field("StrText", { label: "Street", type: "string", mapTo: content("address.street") }),
          city: field("StrText", { label: "City", type: "string", mapTo: content("address.city") }),
          country: field("StrText", { label: "Country", type: "string", mapTo: content("address.country") }),
          location: field("StrGeo", { label: "Location", type: "geo", mapTo: content("coordinates"), required: true }),
          website: field("StrText", { label: "Website", type: "string", mapTo: content("website") }),
          phone: field("StrText", { label: "Phone", type: "string", mapTo: content("contact.phone") }),
        },
      },
    },
  ],
};
export const venueManifest = builtInPost(venueEnvelope);
```

## Utility Functions Examples

### Helper: Validate Manifest

```typescript
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(myEnvelope);
// `fatal`: not loaded; `event`: changes the events, composers won't publish with it
const blocking = issues.filter((i) => i.severity === "fatal" || i.severity === "event");

if (!post || blocking.length > 0) {
  console.error("Manifest issues:", blocking.map((i) => `${i.code} at ${i.path}`));
  // Handle validation failure
} else {
  console.log("Manifest is valid!");
}
```

### Helper: Get Required Fields

```typescript
import { getRequiredFields } from "@stufftr/manifest/manifest";

const requiredFields = getRequiredFields(restaurantReviewManifest);
console.log(
  "Required fields:",
  requiredFields.map((f) => f.id),
);
// Output: ['reviewText', 'rating', 'venueName']
```

### Helper: Get Fields by Kind

```typescript
import { getFieldsByKind } from "@stufftr/manifest/manifest";

const kind1Fields = getFieldsByKind(restaurantReviewManifest, 1);
console.log(
  "Kind 1 fields:",
  kind1Fields.map((f) => f.id),
);
// Output: ['reviewText', 'rating']

const kind30078Fields = getFieldsByKind(restaurantReviewManifest, 30078);
console.log(
  "Kind 30078 fields:",
  kind30078Fields.map((f) => f.id),
);
// Output: ['venueName', 'venueAddress', 'location', 'cuisine']
```

### Helper: Working with NIP-78 Paths

```typescript
import { setNip78Value, getNip78Value } from "@stufftr/manifest/nip78";

// Set a nested value
const data = {};
setNip78Value(data, "venue.name", "Mario's Pizzeria");
setNip78Value(data, "venue.location.lat", 40.7128);

console.log(data);
// { venue: { name: "Mario's Pizzeria", location: { lat: 40.7128 } } }

// Get a nested value
const venueName = getNip78Value(data, "venue.name");
console.log(venueName); // "Mario's Pizzeria"
```

---

## Working Examples in the Repository

### Basic Web Components Example

Location: `examples/basic/`

Features:

- Vanilla Web Components with nostr-shard-signer sign-in
- Composer with live preview
- Feed with search and filtering
- Manifest creator tool

Run it:

```bash
cd examples/basic
pnpm install
pnpm dev
```

### React Example

Location: `examples/react-demo/`

Features:

- React with Vite
- useNostrAuth hook
- NostrPostComposer and NostrPostFeed components
- Responsive design

Run it:

```bash
cd examples/react-demo
pnpm install
pnpm dev
```

### Next.js Example

Location: `examples/nextjs-demo/`

Features:

- Next.js 14 with App Router
- Server and client components
- Tailwind CSS styling
- Full authentication flow

Run it:

```bash
cd examples/nextjs-demo
pnpm install
pnpm dev
```

---

## Advanced Patterns

### Pattern 1: Multi-Step Form

```tsx
import { useState } from "react";
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { useNostrSigner } from "@stufftr/react";

function MultiStepForm({ pubkey }: { pubkey: string }) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({});
  const { signEvent, publishEvent } = useNostrSigner();

  const handleComplete = async () => {
    const result = coordinateEvents(manifest, formData, { pubkey });
    if (result.success) {
      const signedEvent = await signEvent(result.data.events[0]);
      await publishEvent(signedEvent);
    }
  };

  return (
    <div>
      {step === 1 && (
        <Step1
          data={formData}
          onChange={setFormData}
          onNext={() => setStep(2)}
        />
      )}
      {step === 2 && (
        <Step2
          data={formData}
          onChange={setFormData}
          onNext={() => setStep(3)}
        />
      )}
      {step === 3 && <Step3 data={formData} onSubmit={handleComplete} />}
    </div>
  );
}
```

### Pattern 2: Draft Saving

```tsx
import { useState, useEffect } from "react";
import { NostrPostComposer } from "@stufftr/react";

function DraftComposer({ pubkey }: { pubkey: string }) {
  const [draft, setDraft] = useState<Record<string, unknown>>({});

  // Load draft from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("nostr-draft");
    if (saved) {
      setDraft(JSON.parse(saved));
    }
  }, []);

  // Save draft periodically
  const handleChange = (data: Record<string, unknown>) => {
    setDraft(data);
    localStorage.setItem("nostr-draft", JSON.stringify(data));
  };

  const handlePublish = () => {
    localStorage.removeItem("nostr-draft");
  };

  return (
    <NostrPostComposer
      pubkey={pubkey}
      initialData={draft}
      onChange={handleChange}
      onPublish={handlePublish}
    />
  );
}
```

### Pattern 3: Event Validation Before Publishing

```tsx
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { validateManifest } from "@stufftr/manifest/manifest";

async function publishWithValidation(manifest, formData, pubkey) {
  // 1. Validate manifest
  const manifestCheck = validateManifest(manifest);
  if (!manifestCheck.success) {
    throw new Error(`Invalid manifest: ${manifestCheck.error}`);
  }

  // 2. Coordinate events
  const result = coordinateEvents(manifest, formData, { pubkey });
  if (!result.success) {
    throw new Error(`Validation failed: ${result.error}`);
  }

  // 3. Additional custom validation
  const { events } = result.data;
  for (const event of events) {
    if (event.content.length > 10000) {
      throw new Error("Content too long");
    }
  }

  // 4. Sign and publish
  // ... your signing/publishing logic

  return events;
}
```

---

## Next Steps

- 📖 See [QUICKSTART.md](./QUICKSTART.md) for installation guides
- 🏗️ Read [ARCHITECTURE.md](./ARCHITECTURE.md) to understand the design
- 🔌 Learn about [PLUGINS.md](./PLUGINS.md) for creating custom plugins
- 💻 Explore the [examples/](./examples) folder for complete working code

## Need Help?

- 🐛 [Report bugs](https://github.com/stufftr-org/kit/issues)
- 💬 [Discussions](https://github.com/stufftr-org/kit/discussions)
- 📚 [Full documentation](./README.md)
