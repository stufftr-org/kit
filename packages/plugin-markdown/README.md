# @stufftr/plugin-markdown

Markdown for stufftr: an editor that formats while you type, and safe HTML for text written by anyone.

```bash
npm install @stufftr/plugin-markdown
```

## Main entry (no UI)

```ts
import { formatMarkdown, markdownText, renderMarkdown } from '@stufftr/plugin-markdown';

renderMarkdown('**Hello** <script>alert(1)</script>'); // '<p><strong>Hello</strong> &lt;script&gt;…'
markdownText('**Hello** [there](https://example.com)'); // 'Hello there'
formatMarkdown({ text: 'Hello', start: 0, end: 5 }, 'bold').text; // '**Hello**'
```

| Export | Does |
| --- | --- |
| `renderMarkdown(text, options?)` | Safe HTML: raw HTML is shown as text, `javascript:` links aren't links, links open in a new tab. `images: false` makes pictures links, so reading loads nothing |
| `markdownText(text)` | The text without Markdown signs, for a preview or a notification |
| `markdownRuns(text)` | The text in parts with their formatting, for an editor of your own |
| `formatMarkdown(edit, format)`, `shortcutFormat(key)`, `MARKDOWN_FORMATS` | Formatting the selection of a text box, and the keyboard shortcuts for it |
| `markdownFromHtml(root)` | Markdown from an editor's HTML nodes |
| `markdownPlugin` | The field |

## `/web`

```ts
import '@stufftr/plugin-markdown/web';

const view = document.createElement('str-markdown-view');
Object.assign(view, { value: '# Hello\n\nThis is **Markdown**.' });
document.body.append(view);
```

- `<str-markdown-input>`: the whole field: formatted editor, toolbar, switch to plain Markdown. `.value`, `.field`, `.messages`; dispatches `str-value-changed`.
- `<str-markdown-view>`: the text formatted. `.value`, `.field`.
- Its parts, also on their own: `<str-markdown-wysiwyg>` (`/web/wysiwyg`), `<str-markdown-live>` (`/web/live`: a text box that shows the formatting and keeps the Markdown signs) and `<str-markdown-toolbar>` (`/web/toolbar`).

The composer and view load it for post types with a `StrMarkdown` field once its stub is registered: `import '@stufftr/plugin-markdown/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.

## `/react`

```tsx
import { StrMarkdownInput } from '@stufftr/plugin-markdown/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrMarkdownInput` | `<str-markdown-input>` | The input of a `StrMarkdown` field | `onChange` |
| `StrMarkdownView` | `<str-markdown-view>` | A `StrMarkdown` field’s value |  |
| `StrMarkdownLive` | `<str-markdown-live>` | An editor that shows Markdown formatted while typing |  |
| `StrMarkdownWysiwyg` | `<str-markdown-wysiwyg>` | An editor without Markdown signs |  |

## `StrMarkdown` in a post type

<!-- #region manifest -->
A `StrMarkdown` element, usually mapped to the content:

```json
"body": {
  "type": "StrMarkdown",
  "props": {
    "label": "Text",
    "type": "string",
    "defaultMode": "wysiwyg",
    "mapTo": [{ "kind": 30023, "target": "content" }]
  },
  "children": []
}
```

The text is published as Markdown, as written; `<str-markdown-view>` shows it as safe HTML (`renderMarkdown`).
<!-- #endregion manifest -->

The props of `StrMarkdown` (`defaultMode`, `minHeight`) are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).
