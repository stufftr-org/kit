# @stufftr/plugin-media

Photos, videos and sounds for stufftr: shrinks and uploads files, writes `imeta` tags, and shows them, one by one or as a gallery.

```bash
npm install @stufftr/plugin-media
```

## Main entry (no UI)

```ts
import { eventMedia, extractMediaUrls, isMediaUrl } from '@stufftr/plugin-media';

extractMediaUrls('Look: https://example.com/cat.jpg'); // ['https://example.com/cat.jpg']
isMediaUrl('javascript:alert(1)'); // false

const event = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  kind: 20,
  created_at: 1,
  content: '',
  tags: [['imeta', 'url https://example.com/cat.jpg', 'm image/jpeg']],
};
eventMedia(event)[0]?.url; // 'https://example.com/cat.jpg'
```

| Export | Does |
| --- | --- |
| `extractMediaUrls(text)` | The links to media files in a text |
| `eventMedia(event)`, `mediaOfEvents(events)` | The photos and videos of posts, from `imeta` tags, other tags and the text |
| `isMediaUrl(url)`, `mediaShownAs(url)` | Whether a value may be shown at all (never `javascript:`), and as what: `image`, `video` or `link` |
| `encryptFile`, `decryptFile` | Files only the receiver can open, as chats send them |
| `ANY_FILE_SERVERS` | Blossom servers that take any file, for who has none |
| `stripJpegMetadata(bytes)` | A JPEG without its metadata, such as where it was taken |
| `mediaPlugin`, `mediaActions`, `MEDIA_POST_ENVELOPE` | The field, its actions, and the photos and videos post type |

## `/browser`

Uploading, for any UI; it needs the browser but no elements.

```ts
import { uploadMedia } from '@stufftr/plugin-media/browser';

const picker = document.querySelector<HTMLInputElement>('input[type=file]');
picker?.addEventListener('change', async () => {
  const file = picker.files?.[0];
  if (file) console.log((await uploadMedia(file)).url);
});
```

`uploadMedia(file, options?)` uploads to the user's Blossom servers, then to nostr.build, signed with the page's signer.
Shrinking (`compressImage`), pasting and dropping into a text box (`handleMediaPaste`, `handleMediaDrop`) and uploading later (`prepareUploadLater`) are here too.

In test mode (`setDryRun` of `@stufftr/signer`) nothing is uploaded or signed: the file stays on the device under the URL it will have on the user's first Blossom server (without one, the first of `ANY_FILE_SERVERS`), shows there, and is uploaded when the test post is published for real.

Photos of a post for a private space can be encrypted ([#790](https://github.com/stufftr-org/kit/issues/790)): `prepareUploadLater(file, config, { atPublish: true })` keeps the file on the device until its post is published, and `uploadPrepared(upload, file, { encrypt: true })` (`uploadEncrypted`) uploads it encrypted, its URL carrying the key.
`waitsFor(offers, config)` says what a new file waits for: Wi-Fi, its post, or nothing.

## `/web`

```ts
import '@stufftr/plugin-media/web';

const view = document.createElement('str-media-view');
Object.assign(view, { value: ['https://example.com/cat.jpg'] });
document.body.append(view);
```

- `<str-media-input>`: choosing, shrinking and uploading files. `.value` (a list of URLs), `.field`; dispatches `str-value-changed`.
- `<str-media-view>`: `.value`, `.field`, `author` (their other servers are tried when a picture fails).
- `<str-media-gallery>`: the photos and videos of posts: `.events`, or `.targets` (addresses or ids, loaded with the posts about them), `.relays`, `.config`, `.messages`.

The composer and view load it for post types with a `StrMedia` field once its stub is registered: `import '@stufftr/plugin-media/stub'` (small: it loads `/web` when needed). The CDN bundle registers it. So does `@stufftr/web`.

## `/react`

```tsx
import { StrMediaInput } from '@stufftr/plugin-media/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrMediaInput` | `<str-media-input>` | The input of a `StrMedia` field | `onChange` |
| `StrMediaView` | `<str-media-view>` | A `StrMedia` field’s value |  |
| `StrMediaGallery` | `<str-media-gallery>` | Photos and videos as a grid, a row or a feed |  |

## Photos and files in a post type (`StrMedia`)

<!-- #region manifest -->
A `StrMedia` element; its value is a list of the files' URLs:

```json
"photos": {
  "type": "StrMedia",
  "props": {
    "label": "Photos",
    "type": "string[]",
    "schema": { "maxItems": 10 },
    "accept": ["image/*", "video/*"],
    "imeta": true,
    "mapTo": [{ "kind": 1, "target": "tag", "tagName": "r" }]
  },
  "children": []
}
```

Each file is published in the mapped tag (`["r", "https://…/a.jpg"]`) and, with `imeta: true`, also as an `imeta` tag (NIP-92) with what is known of it (type, size, dimensions, hash, the description with `alt: true`), `["imeta", "url https://…/a.jpg", "m image/jpeg", …]`.
A field mapped to the `imeta` tag itself writes only those (NIP-68 pictures, `MEDIA_POST_ENVELOPE`).
Files are shrunk and their location and other metadata removed before they upload (`keepMetadata: true` keeps them); in a form with `upload-later` they may wait for wifi in the outbox, unless the field's `uploadLater: false`.
<!-- #endregion manifest -->

The props of `StrMedia` (servers, sizes, quality, …) are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).
