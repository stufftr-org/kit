# ADR-0016: Dashboards are component trees

- **Status:** Accepted; the syntax, and no values per breakpoint: [ADR-0022](0022-dashboard-syntax.md)
- **Date:** 2026-12-11
- **Issues:** #458, #557, #559, #645

## Context
Dashboard manifests (#458) put components on a page: lists of chats, a selected chat, maps, lists of posts and articles, filters, settings, navigation between views, desktop and mobile. One option was a layout config with named regions per breakpoint, read by one big component.

## Decision
- A dashboard is a **tree of components**, each named by registry id (ADR-0010), with `input`, optional `output`, and `children` in the parent's named slots.
- **Layout pieces are components** (shell, grid, split, sidebar, drawer, toolbar, tabs, nav rail, footer); they handle desktop and mobile themselves, and an input may take a value per breakpoint.
- **Inputs are just inputs**, for fields and components alike; a field is an elementary component. Each input value is fixed or bound to a shared value declared in the dashboard's `state`; `output` says where a component's outputs go.
- The tree is data; each platform registers its own implementations under the same ids (web components for DOM frameworks; native React components where performance needs it, e.g. the map; React Native).

## Consequences
- Which layout components, built or from a library, is decided in #645.
- Exact keys (`$bind`, slots, per-breakpoint values, a field's value contract next to its plugin's static input) are fixed when MANIFEST.md is rewritten (#557).
- Risk: it could grow into a page builder; v2 starts with the tree, bindings and a small set of layout components, without a visual editor.
