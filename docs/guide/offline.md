# Drafts, offline and sync

Besides the relays, `@stufftr/local` keeps events on the device: posts that aren't sent at once, an offline cache, and private spaces.
Each is off until the app turns it on; a page without them keeps nothing.
What it means for the people using the app is in [Your data](/users/your-data.md).

## Posts that wait: the outbox

A form offers them with attributes, or every form of the page with `setComposerDefaults` (`@stufftr/web/composer-defaults`):

```html
<str-post mode="compose" drafts schedule upload-later></str-post>
<str-post-outbox></str-post-outbox>
```

- **`drafts`** adds "Save draft": the values are kept on the device, unsigned, with their photos, and removed once published.
  `<str-post-outbox>` lists them; its `outbox-edit` event and `openDraft(item)` open one in the form again.
- **`schedule`** adds "Publish at…": the post is signed now and sent at that time while the app is open, or when it opens next (call `ensureOutboxRunner()` at app start).
- **`upload-later`** offers "On Wi-Fi only" at photo fields: the photos wait with the post and upload on wifi or when the user asks, and the post is published after.

```js
outboxElement.addEventListener("outbox-edit", async (e) => {
  Object.assign(composer, await openDraft(e.detail));
});
```

In React: `<StrPost drafts />` and `<NostrPostOutbox onEdit={…} />`.

## Offline

`startOfflineCache()` (`@stufftr/local/idb`) keeps what the user reads anyway, so feeds and posts answer from the device when no relay does.
It keeps the user's own events, what they point to, the people they follow and open conversations, within a share of the browser's storage; the least recently read go first.
An installable app (`@stufftr/pwa`) also keeps the app itself for offline, and receives shares from other apps; see the [PWA README](https://github.com/stufftr-org/kit/blob/main/packages/pwa/README.md) and the [share example](https://stufftr.org/kit/examples/pwa-share/).

## Between the user's devices

`startEvolustrSync()` (`@stufftr/local/evolustr`; `split/sync.js` of the CDN) syncs drafts and settings between the user's devices through Evolu, which sees only encrypted changes.
The app decides what syncs (by default drafts only), and the user can switch parts off.
Photos never sync: a draft's photos stay on the device where they were added.

## Values a page keeps

A page's state (a reader's theme, a filter they chose) is kept where the manifest proposes (`persist`) or the app chooses: on the device, in the user's private sync, in their Nostr settings, or in a group's space.
Nothing leaves the device before the user agreed.

Everything above, and the relay helpers and relay health checks, is in the [local README](https://github.com/stufftr-org/kit/blob/main/packages/local/README.md).
