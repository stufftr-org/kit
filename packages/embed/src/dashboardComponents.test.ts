// @vitest-environment happy-dom
import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/list/components';
import '@stufftr/web/components';
import '@stufftr/wiki/components';
import { getComponent, listComponents, loadComponent } from '@stufftr/plugins/components';
import type { LitElement } from 'lit';
import { describe, expect, it } from 'vitest';

const ids = listComponents().map((c) => c.id);
const keysOf = (schema: unknown): string[] =>
  Object.keys((schema as { properties?: object } | undefined)?.properties ?? {});

/** Inputs in a contract (#693) that its element takes in a later sub-issue of #691 */
const PENDING: Readonly<Record<string, readonly string[]>> = {
  // TODO(#695): StrPost composes and publishes a post type, with its contract
  'str-post': ['postType', 'rules', 'output', 'publishFormats', 'actions', 'linkManifest'],
  // TODO(#696): lists of a post type
  'str-agenda': ['postType'],
  'str-feed': ['postType'],
};

/** Every package's components: their contracts and elements agree (ids are public API) */
describe('components for dashboards', () => {
  it('keep their ids', () => {
    expect([...ids].sort()).toMatchInlineSnapshot(`
      [
        "str-agenda",
        "str-aggregate",
        "str-article",
        "str-button",
        "str-combo",
        "str-composer",
        "str-date-picker",
        "str-drawer",
        "str-event",
        "str-feed",
        "str-list-view",
        "str-post",
        "str-split",
        "str-tab",
        "str-tabs",
        "str-wiki-page",
      ]
    `);
  });

  // TODO(#696): StrTab and StrAggregate get their elements
  const drawn = ids.filter((id) => getComponent(id)?.tagName !== undefined);

  it.each(drawn)('%s: each input is a property of its element', async (id) => {
    await loadComponent(id);
    const component = getComponent(id);
    const element = customElements.get(component?.tagName ?? '') as typeof LitElement | undefined;
    const pending = PENDING[id] ?? [];
    const keys = keysOf(component?.input).filter((key) => !pending.includes(key));
    const input = Object.fromEntries(keys.map((key) => [key, 'x']));
    const properties = Object.keys(component?.properties?.(input) ?? input);
    expect(properties.filter((name) => !element?.elementProperties.has(name))).toEqual([]);
    // Each output comes with an event; other events are gestures (a button's `press`)
    const events = Object.keys(component?.events ?? {});
    expect(keysOf(component?.output).filter((name) => !events.includes(name))).toEqual([]);
  });
});
