# Share into a post (PWA example)

A plain-HTML installable app (no build) on `@stufftr/pwa` from the CDN: share a link, text or a photo from another app and it opens here as a new post (the text in the post, photos in its media field).

- **Post presets** (`app.js`, `@stufftr/posts` and `/web`): "Post as" picks one.
  A preset is a post type (a manifest's address, id or JSON, never published) with the values filled in first, entered in that post type's own form, and the options of the post's `<str-post>` (`StrPost`): fixed fields, relays, "Upload later", parts left out, ….
  Their form is generated from `StrPost`'s properties (`postOptionsManifest`), so a new property shows up here without a change.
  New, Edit, Duplicate, Delete, and "Save as preset" from the form as it is (without what was shared).
  The one used last is picked next time, also when something is shared (`applyPreset`).
  Test mode is app-wide, in the header (on until turned off).
- **Sync**: presets and drafts sync between the user's devices from the start once signed in (`split/sync.js`, `<str-post-sync>` under "Sync between your devices"); the user can turn either off.
  Without it they stay on this device.
- **Shares** (`@stufftr/pwa`): the shared text and link go into the preset's fields (those its manifest marks `share`, else the post text), photos into its media field (`addFilesToComposer`); the form starts again with them (`applyPreset`, the post's `restart`).
  Photos upload at once, signed with the user's key: shared before signing in, they wait, the sign-in opens (`requestSignIn`, `onSignInNeeded`), and they go in once signed in.
- `sw.js` is the CDN's service worker parts (`importScripts('…/pwa-sw.js')`) and the files kept for offline (the split modules; their shared parts as they're used).
  They're fetched from the network first (the version is written by hand, not a hash), so a new deploy reaches an installed app at once; changing the version (`'v4'`) drops the old copies.
- `manifest.webmanifest`: hand-written here; `buildWebManifest` from the package makes one.

It loads stufftr from its site's root (`../../`), as GitHub Pages and the PR previews serve it, so a preview tests that PR's build.
A copy on another site uses `https://stufftr.org/kit/` instead (in `index.html`, `app.js` and `sw.js`), and leaves out `../shared/`: the bar and page layout of all these examples.

## Run it

Service workers need `localhost` or HTTPS:

```bash
pnpm preview:pages   # builds the site, then open /examples/pwa-share/
```

Install it (Chrome or Edge: "Install app"), then share from another app: Android lists it in the share sheet.
iPhone and iPad don't let web apps receive shares; paste there.

Without a phone, a form posted to `share-target` from the page itself goes through the service worker the same way (a share target is a form post): the page opens with the shared text.
