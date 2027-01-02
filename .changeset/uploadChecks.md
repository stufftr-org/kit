---
"@stufftr/core": patch
"@stufftr/plugin-media": patch
---

Files are uploaded to public `https://` servers only, a server's answer must give a public `https://` URL (for Blossom one that names the file by its hash), and the authorization of a NIP-96 upload names the file (`payload`).
