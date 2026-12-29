---
"@stufftr/core": patch
"@stufftr/signer": patch
"@stufftr/local": patch
"@stufftr/chat": patch
"@stufftr/plugin-media": patch
---

`@stufftr/core/helpers/hex` has the hex helpers every package uses: `bytesToHex`, `hexToBytes`, `isHex`, `isPubkey`, `isEventId` and `sha256Hex`. A stored key that isn't valid hex (a bunker's connection, a private space's or a file's key) is now an error that says so; it was read as zero bytes before.
