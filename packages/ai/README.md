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
  - `askFill(manifest, { provider, apiKey, text, image?, exclude?, values?, onStatus? })`: the AI's answer (`fillPrompt(manifest, text, { exclude?, values?, hasImage?, today?, instructions? })` with `fillSchema(manifest, exclude?)`, the form as JSON Schema from the field plugins' `jsonSchema`).
  - `suggestedFillLinks(manifest, answer, { text, hasImage?, exclude?, values? })`: the links in it that the text doesn't have, checked with their site where that can be asked (`checkSuggestedLinks` of `@stufftr/plugin-links`).
  - `readFill(manifest, answer, { text?, hasImage?, confirmed?, exclude?, values? })`: the answer as form data, each field's `resolve` action applied; what a field can't hold (a word for a number) is in `refused` with why, by field id. With `text`, a link it doesn't have is left out unless it's in `confirmed`, as AIs make links up.
  - `unusedAnswers(manifest, answer, formData, { exclude?, values?, refused? })`: what the AI gave that isn't in `formData` (`{ label, text, reason?, isUnknown? }[]`): a place that wasn't found, what a field refused (`reason`, with `refused` of `readFill`), a name the form has no field for (`isUnknown`).
  - `values` is what the form has: the AI gets it as facts and is asked only for the empty fields, so put the result over it. Defaults the user didn't change count as empty.
    Without a text and an image, the AI uses what it knows for certain about those facts, e.g. a band's name.
  - To make a page better, not only fill it: `improve: string[]` (of `askFill` and `fillPrompt`) names fields that have a text the AI may write better.
  - `thinFields(manifest, values)`: the form's short texts, worth improving.
  - `fromVersions(manifest, values, versions)`: what other people's versions of the page (`{ pubkey, values }[]`, newest first) have and the form doesn't, or only shorter. No AI needed.
  - `rewritten(manifest, values, formData, improve)`: what the AI wrote for texts the form has. Both give `Suggestion[]` (`{ id, label, current, suggested, pubkey? }`), to be compared and picked by the user.
- `givenValues(manifest, values)`, `givenFields(manifest, given)`, `givenImage(manifest, given)`, `labelOf(field)`, `fieldsToFill(manifest, { exclude?, values? })`: what the user filled in, its picture to send as the image, and what is left to fill, for an app with its own UI.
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
`rememberedProvider()`, `rememberProvider(providerId)`: the AI picked last (`stufftr:ai-provider`).
`setAiKeyStore({ get, set, getProvider?, setProvider? })` keeps them in the app's own store instead.

To sync them between the user's devices with [`@stufftr/local`](../local/README.md), after importing the providers:

```ts
import { keepAiKeysIn } from '@stufftr/ai/browser';

const sync = startEvolustrSync();
await keepAiKeysIn(sync.settings); // before the first form is drawn
```

`keepAiKeysInSync(names?)` does it with the page's sync as soon as there is one. `onAiKeysChange(listener)` tells when another device changed a key.

- `keepAiKeysIn(settings, names?)`: registers them as data the user chooses the place of (`services/ai/${service}`: `service`, and `key`, a secret only `ai-fill` and `StrAiSettings` read; `aiStores(names?)`), keeps the keys and the AI picked last in a `SettingsStore`, follows changes from other devices, and moves what this browser kept before under the same names. Returns what stops it.
- `names` (`AiSettingNames`: `{ provider?, keys? }`): other setting names than `stufftr:ai-provider` and `stufftr:ai-key:<provider id>`.

## `/web`

`<str-ai-fill>`: the provider, the key (remembered on request) with a folded "How do I get a key?" (the provider's `keySteps` and what the key is), the text and an image; shows the links the text doesn't have to confirm; fills the empty fields of `composer` (`{ manifest, values, restart(prefill), addFiles?, fileOf?, format?, fixedFields? }`, `fixedFields`: ids it leaves alone, e.g. a post's `readonlyFields`) and lists them.
What the form has is sent as facts, its picture as the image unless the user chose another or unticked it, and stays as typed. An image chosen in the dialog also goes into the form's picture field when that is empty (a checkbox); a date the AI read sets the format it chose, e.g. a timed event.
"No key? Use any AI" has the prompt to copy and takes the answer pasted; it's all there is when no provider is registered.
What the AI gave that wasn't found is listed at the end. `text` and `image` are what it opens with, e.g. a post shared from another app: `openComposerItem(post, 'ai-fill', { text, image })` of `@stufftr/web` opens it from the app's own button.
With `improve` it also makes a page better: it first offers what other people's versions have (`composer.otherVersions`), and "Also suggest a better text for: …" asks the AI for the thin texts. Each suggestion is shown next to the text there is, and only the ticked ones replace it.
It sets `composer.aiDraft` when the AI filled something in, so the post is published with the label of [ADR-0029](../../adr/0029-ai-draft-label.md) and shown as "Drafted with AI, checked by the author". What comes from others' versions doesn't count.
It fires `str-ai-filled` (detail: the parsed form data) and `str-action-done`.
`<str-ai-settings>`: which AI the user has and its key, with the same "How do I get a key?", for a settings page; below it where they are kept (this device or all of the user's), once `keepAiKeysIn` keeps them.
`messages` overrides its text (`DEFAULT_AI_SETTINGS_MESSAGES`, and the dialog's). It fires `str-ai-settings-saved`. Parts: `input`, `button`, `primary`.

Importing `/web` registers the dialog as the `ai-fill` action at `composer-menu`, so a composed `StrPost`'s "⋯" menu offers "Fill with AI" (`no-ai-fill` on the post or around it leaves it out).
`messages` overrides its text (`DEFAULT_AI_FILL_MESSAGES`).
Parts: `input`, `button`, `primary`.

## `/components` and `/stub`

`/components` offers both without loading them: `StrAiSettings` for pages and "Fill with AI" in the forms' menus; `/web` loads when somebody opens one.
Both also put the AI picked last and the keys remembered on this device into the user's [backup file](../local/README.md#webbackup).
`registerAi(load)` of `/stub` does it with your own `load`, e.g. one that also imports the providers:

```ts
import { registerAi } from '@stufftr/ai/stub';

registerAi(() =>
  Promise.all([import('@stufftr/ai/claude'), import('@stufftr/ai/gemini'), import('@stufftr/ai/web')])
);
```

A page can place the settings, but it can't read the key: it is the reader's.

## `/react`

- `StrAiFill` (`<str-ai-fill>`, `onFilled`): Fills a form’s fields from a text
- `StrAiSettings` (`<str-ai-settings>`, `onSaved`): The user's AI and its key, and where they are kept

## License

MIT
