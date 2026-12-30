---
"@stufftr/plugin-profile": patch
"@stufftr/plugin-qr": patch
"@stufftr/core": patch
"@stufftr/signer": patch
"@stufftr/cdn": patch
---

`StrPerson` shows a person's card with a Follow button and their QR code, `StrFollow` the button alone, and `StrPersonScan` scans a person's code; all work in manifests. New in `@stufftr/plugin-profile`: `removePersonFromList`, `readFollows`, `onFollowsChange`, `profileQrText`, `personInText`; in `@stufftr/plugin-qr`: `readQr` (`/browser`) and `<str-qr-scan>` (`/web/scan`); in `@stufftr/core/nostr/nip19`: `encodeNprofile`.
