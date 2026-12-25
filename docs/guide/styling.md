# Styling

All components share one look from `@stufftr/ui`: Material 3 style tokens and shared pieces (buttons, fields, cards, chips, dialogs).
A page restyles them on four levels, from a few colors to replacing all their CSS.
Each component's page lists the parts it has, under **Styling**, and its live example tries a few themes.

## 1. Tokens

CSS custom properties named `--str-*`, inherited into every component.
They sit in the cascade layer `str.tokens`, so the page's own CSS always wins:

```css
:root {
  --str-color-primary: #0b57d0;
  --str-font-size: 15px;
  --str-radius: 12px;
}

/* The dark theme has its own values */
.dark {
  --str-color-primary: #a8c7fa;
}
```

Every token is listed in the [ui README](https://github.com/stufftr-org/kit/blob/main/packages/ui/README.md#tokens).

## 2. Themes

A theme is data: a design, colors made from a few seeds, the font, roundness, shadows, size and spacing, and styles for parts.

```ts
import { applyTheme } from "@stufftr/ui/web/theme";

const remove = applyTheme({
  design: "bootstrap", // material (default), fluent, bootstrap, indigo
  scheme: "auto", // light, dark
  seeds: { primary: "#c00", surface: "#fffbe8" },
  font: "Courier Prime, monospace", // the page loads it
  roundness: 0, // 0 square, 0.5 as designed, 1 round
  parts: { "str-post": { media: { filter: "grayscale(1)" } } },
});
```

`applyTheme(theme, element)` themes only that element and what's in it.
A theme may come from anyone (a community's page): `parseTheme` keeps only safe values, and `applyTheme` checks it too.
`<str-theme-editor>` edits one; the [dashboard example](https://stufftr.org/kit/examples/dashboard-demo/) has it.

## 3. Parts

Components expose their key elements as parts with the same names everywhere, so one `::part()` rule styles them all:
`container`, `card`, `header`, `title`, `content`, `footer`, `actions`, `button`, `primary`, `input`, `label`, `hint`, `error`, `chip`, `badge`, `dialog`, `menu`, `avatar`, `media`.

```css
str-post::part(card) {
  border-left: 4px solid var(--str-color-primary);
}
str-post::part(primary) {
  text-transform: uppercase;
}
```

A component inside another forwards its parts, so a rule on `str-calendar-event` reaches the post inside it.

## 4. Style overrides

Add CSS to a component, or replace all its styles, by its tag name or `'*'` for every component; it applies to components already on the page too:

```ts
import { registerStyles, unstyled } from "@stufftr/ui";

registerStyles("str-post", ".str-button { letter-spacing: 0.05em; }");
registerStyles("*", myDesignSystemCss, { mode: "replace" });
unstyled("str-post-feed"); // no styles at all
```

## Light and dark

The `dark` class on an ancestor switches every component to the dark values.
`followColorScheme` sets it from the user's choice, and for `'system'` follows the device:

```ts
import { parseColorScheme } from "@stufftr/ui";
import { followColorScheme } from "@stufftr/ui/web";

followColorScheme(parseColorScheme(localStorage.getItem("theme"))); // 'light', 'dark' or 'system'
```

With nostr-shard-signer on the page, its sign-in widget follows the scheme too.
