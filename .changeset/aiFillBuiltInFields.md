---
"@stufftr/plugins": patch
"@stufftr/web": patch
---

"Fill with AI" asks for text, number, select and checkbox fields again. They were missing from the prompt, so the AI was asked for little more than the description. A field plugin's `jsonSchema` may return `undefined`: the field is described by its type.
