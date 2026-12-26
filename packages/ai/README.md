# @stufftr/ai

AI fill: a post's form filled from text (and an image) by an AI the user picks, with their own API key, called from their browser.
The result is only ever a draft: the user checks it in the composer before anything is published (#598, ADR-0020).

```bash
npm install @stufftr/ai
```

## Main entry (no UI)

```ts
import { fillWithAi, aiProvider } from '@stufftr/ai';
import '@stufftr/ai/claude'; // registers the Claude provider

const filled = await fillWithAi(manifest, {
  provider: aiProvider('claude'),
  apiKey,
  text: 'Friday 9pm: The Band at JAM',
});
if (filled.success) composer.restart(filled.data.formData);
```

- `registerAiProvider(provider)`, `aiProviders()`, `aiProvider(id?)` (the first registered by default).
  `AiProvider`: `{ id, name, keyLabel, keyUrl, note?, keySteps?, ask(request) }` (`keySteps`: how to get a key, shown folded under the key field); `AiRequest`: `{ apiKey, prompt, schema, image?, onStatus? }`, the answer JSON valid against `schema`.
- `fillWithAi` asks and reads the answer. In steps, to let the user confirm links:
  - `askFill(manifest, { provider, apiKey, text, image?, exclude?, onStatus? })`: the AI's answer (`fillPrompt(manifest, text, { exclude?, today?, instructions? })` with `fillSchema(manifest, exclude?)`, the form as JSON Schema from the field plugins' `jsonSchema`).
  - `suggestedFillLinks(manifest, answer, { text, hasImage?, exclude? })`: the links in it that the text doesn't have, checked with their site where that can be asked (`checkSuggestedLinks` of `@stufftr/plugin-links`).
  - `readFill(manifest, answer, { text?, hasImage?, confirmed?, exclude? })`: the answer as form data, each field's `resolve` action applied. With `text`, a link it doesn't have is left out unless it's in `confirmed`, as AIs make links up.
- `DEFAULT_AI_FILL_MESSAGES`, `AiFillMessages`: the dialog's text (its "How do I get a key?" included), also for apps with their own UI.
- `AI_FILL_ACTION` (`ai-fill`), `AI_FILL_INPUT`: a manifest declares `{ id, action: "ai-fill", place: "composer-menu", input: { exclude: ["field-id"] } }` to keep fields out of it (`excludedFields`, `fillManifest`).
  How to write a field's `description` so it instructs the AI: [MANIFEST.md](../../MANIFEST.md#descriptions-that-instruct-the-ai).

## Providers

Each subpath registers its provider when imported; its SDK is a peer dependency, loaded only when someone asks.

| Subpath | Provider | SDK |
| --- | --- | --- |
| `@stufftr/ai/claude` | `claudeProvider`, `askClaude(request, { model? })` | `@anthropic-ai/sdk` |
| `@stufftr/ai/gemini` | `geminiProvider`, `askGemini(request, { models? })` (a busy model falls back to the next) | `@google/genai` |

A provider with heavy dependencies gets a package of its own (`@stufftr/ai-routstr`).

## `/browser`

`imageOfFile(file)` (an image for a request), `rememberedKey(providerId)`, `rememberKey(providerId, key | undefined)`: the user's keys on this device (`stufftr:ai-key:<provider id>`).
`setAiKeyStore({ get, set })` keeps them in the app's own store instead, e.g. synced settings.

## `/web`

`<str-ai-fill>`: the provider, the key (remembered on request) with a folded "How do I get a key?" (the provider's `keySteps` and what the key is), the text and an image; shows the links the text doesn't have to confirm; fills `composer` (`restart(prefill)`), fires `str-ai-filled` (detail: the parsed form data) and `str-action-done`.
Importing `/web` registers it as the `ai-fill` action at `composer-menu`, so a composed `StrPost`'s "⋯" menu offers "Fill with AI" (`no-ai-fill` on the post or around it leaves it out).
`messages` overrides its text (`DEFAULT_AI_FILL_MESSAGES`).
Parts: `input`, `button`, `primary`.

## `/react`

- `StrAiFill` (`<str-ai-fill>`, `onFilled`): Fills a form’s fields from a text

## License

MIT
