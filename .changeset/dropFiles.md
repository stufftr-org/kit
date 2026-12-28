---
"@stufftr/chat": patch
"@stufftr/ui": patch
"@stufftr/plugin-media": patch
"@stufftr/web": patch
---

Files dropped anywhere on a photo or file field, or a text with "Add media", are added to it, and those dropped on a chat wait with the message (`takeDroppedFiles` in `@stufftr/ui/web/file-drop` for other elements).
