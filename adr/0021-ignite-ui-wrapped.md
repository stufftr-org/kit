# ADR-0021: Ignite UI for layout and controls, wrapped; our tokens share its palette

- **Status:** Accepted
- **Date:** 2026-12-15
- **Issues:** #645, #458, #559

## Context
Dashboards (ADR-0016) need a drawer, a splitter, tabs, a date picker and a combo that work with the keyboard, on touch and in every theme. Building them is a lot of work that isn't ours to do. Published dashboards live long, so they can't depend on one library's names.

## Decision
- **Ignite UI for Web Components** (`igniteui-webcomponents`, MIT, pinned version) draws them. Each is a thin wrapper in `@stufftr/ui/web/*` with our properties, events and parts (`<str-split>`, `<str-drawer>`, `<str-tabs>`, `<str-date-picker>`, `<str-combo>`). No `igc-*` name, slot, part or attribute is public, and a dashboard names only our components.
- **The CSS primitives stay** (`str-button`, `str-card`, …), and `<str-dialog>` too. They match because the `--str-*` color tokens derive from the same palette (`--ig-*`), made from a few seed colors.
- **A theme is data** (`StrTheme`): design system, light/dark, seeds, font, roundness, elevation, size, spacing, part styles. It may come from anyone, so it is checked; error, warning, success and info colors can't be set.
- **The library loads on demand**, per component, when one is on a page. Until then the wrapper shows its content plainly.
- Its tile manager and chat aren't used. Form fields move to it only when their plugin is changed anyway.

## Consequences
- Another library can replace it behind the wrappers without touching published data.
- Pages with tokens of their own (`--str-color-primary`) keep working; that color reaches the wrapped components too.
- Colors are computed with CSS relative colors: browsers from 2023 on.
- `<str-split>` keeps its panes side by side on a narrow screen. A dashboard shows something else there with `visible` (#458); there is no breakpoint system of our own.
- The library's styles per design system are copied into generated files (`pnpm --filter @stufftr/ui ignite`): run it again after an update.
