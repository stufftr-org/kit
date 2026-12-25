---
"@stufftr/signer": minor
"@stufftr/posts": minor
"@stufftr/ui": minor
"@stufftr/plugin-media": patch
"@stufftr/web": patch
"@stufftr/chat": patch
"@stufftr/local": patch
---

In test mode (`setDryRun`) photos and files are no longer uploaded: they stay on the device and show in the form, the post, feeds and chats there. Publishing a test post for real uploads its files first; removing it, or clearing the log, removes them. New: `dryRunFile`, `isDryRunFile`, `dryRunFilesIn`, `uploadDryRunFilesOf` and `fetchBlob` in `@stufftr/signer`, `shownUrl` and `loadShownUrl` in `@stufftr/posts/browser`; a `<str-lightbox>` slide's `url` may be a function that loads it.
