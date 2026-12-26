---
"@stufftr/ai": minor
"@stufftr/web": patch
---

"Fill with AI" keeps what you typed: it is sent to the AI as facts, with the picture in the form, and only empty fields are filled, then listed to check. A name alone is enough. `askFill`, `readFill` and `suggestedFillLinks` take the form's `values`; without them nothing changes. `str-action-done` now follows once the user closed that list, `str-ai-filled` still when it's filled.
