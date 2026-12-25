# @stufftr/plugin-hashtag

Hashtags field for stufftr: typed as chips or found in the post's text, written as `t` tags.

```bash
npm install @stufftr/plugin-hashtag
```

## Main entry (no UI)

```ts
import { extractHashtags, normalizeTag } from '@stufftr/plugin-hashtag';

extractHashtags('Reading #Nostr and #bitcoin, volume #1'); // ['nostr', 'bitcoin']
normalizeTag('#Coffee'); // 'coffee'
```

| Export | Does |
| --- | --- |
| `extractHashtags(text)` | The hashtags in a text, each once, in lower case; numbers like `#1` aren't hashtags |
| `normalizeTag(raw)` | One hashtag in lower case, without `#` and signs that can't be in one |
| `maxTags(field?)` | How many a field takes: the value schema's `maxItems`, default 20 |
| `hashtagPlugin` | The field: checks its value, a list of strings |
| `hashtagActions` | The field action `hashtag-extract`: adds the hashtags of the text to the field while the user types |

## `/web`

```ts
import '@stufftr/plugin-hashtag/web';

const input = document.createElement('str-hashtag-input');
input.addEventListener('str-value-changed', (event) => {
  console.log((event as CustomEvent<{ value: string[] }>).detail.value);
});
document.body.append(input);
```

- `<str-hashtag-input>`: `.value`, `.field`; dispatches `str-value-changed`.
- `<str-hashtag-view>`: `.value`, `.field`.

The composer and view load it for post types with a `StrHashtag` field once its stub is registered: `import '@stufftr/plugin-hashtag/stub'` (small: it loads `/web` when needed). The CDN bundle registers it. So does `@stufftr/web`.
The props of `StrHashtag` (`suggestions`, `autoExtract`) are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).
