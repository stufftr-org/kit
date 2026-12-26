---
"@stufftr/core": patch
"@stufftr/map": minor
---

Maps draw their vector tiles with MapLibre 6. It needs WebGL 2, and is about 410 KB gzipped instead of 285 KB. Its worker is part of the package: nothing to set up in a bundler. `asError` keeps the message of an error that isn't an `Error`.
