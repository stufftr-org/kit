# ADR-0022: The syntax of dashboards

- **Status:** Accepted
- **Date:** 2026-12-15
- **Issues:** #458, #653, #645, #326, #670
- **Supersedes:** the open syntax and the per-breakpoint input values of [ADR-0016](0016-dashboards-as-component-trees.md)

## Context
ADR-0016 decided that a dashboard is a tree of components and left the keys open. Published dashboards are data others build on, so the keys are costly to change.

## Decision
- A dashboard is a manifest of format 2 with **`root` instead of `fields`**, kind 30078, labelled `dashboard` (`stufftr.type`, #653).
- A node has `component` (registry id), `id`, `slot`, `input`, `output`, `visible`, `children`. `slot` is the slot of the parent's component.
- **`state`** declares the shared values by key, each with a JSON Schema; `default` is its start. An input follows one with **`{ "$bind": "<key>" }`**, at any depth of the value. `output` maps an output's name to a key. Only filters and choices are shared this way: each component loads its own data.
- **`visible`** is JSON Logic over `state.*`, `screen.*` (`width`, `height` of the viewport) and `user.*` (`pubkey`), with the operators of manifest rules.
- **No layout system and no values per screen size.** Layout is components (ADR-0021); a narrow screen shows another node through `visible`.
- A component's contract (`input`, `output`) decides what reaches its element: an input the contract doesn't name is never set.
- What can't be used is left out with an issue; the rest is shown. A run of more than 100 changes of the state without a pause is stopped as a loop.

## Consequences
- The ids `str-split`, `str-feed`, `str-agenda`, … and the names of their inputs are public API.
- `visible` hides, it doesn't protect: everyone can read a published dashboard.
- A dashboard and a manifest share the `d` tag's form (`stufftr:<id>`), so one author gives them different ids.
- Showing the same component in two places for two screen sizes makes two elements; the new one loads its data again.
