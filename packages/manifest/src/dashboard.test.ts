import { describe, expect, it } from 'vitest';
import {
  type Dashboard,
  isDashboard,
  loadDashboard,
  loadDashboardJson,
  MAX_DASHBOARD_DEPTH,
  MAX_DASHBOARD_NODES,
  mergeDashboards,
} from './dashboard';
import { loadManifest } from './loader';

const page = (more: Record<string, unknown> = {}) => ({
  format: 2,
  id: 'scene',
  version: '1.0.0',
  state: { genre: { type: 'string', default: 'punk' } },
  root: {
    component: 'str-split',
    children: [
      { component: 'str-combo', slot: 'start', output: { value: 'genre' } },
      { component: 'str-feed', slot: 'end', input: { tags: { t: { $bind: 'genre' } } } },
    ],
  },
  ...more,
});
const codes = (raw: unknown, options = {}) =>
  loadDashboard(raw, options).issues.map((i) => `${i.code} ${i.path}`);

const contracts: Record<string, object> = {
  'str-split': { input: { type: 'object', properties: {} } },
  'str-combo': {
    input: { type: 'object', properties: { options: { type: 'array' } } },
    output: { type: 'object', properties: { value: {} } },
  },
  'str-feed': {
    input: {
      type: 'object',
      properties: { limit: { type: 'integer' }, tags: { type: 'object' } },
    },
  },
};
const options = { component: (id: string) => contracts[id] };

describe('loadDashboard', () => {
  it('loads a tree without issues', () => {
    const loaded = loadDashboard(page(), options);
    expect(loaded.issues).toEqual([]);
    expect(loaded.dashboard?.root?.children).toHaveLength(2);
  });

  it('is what loadManifest gives for a root without fields', () => {
    expect(isDashboard(page())).toBe(true);
    expect(loadManifest(page())).toMatchObject({ dashboard: { id: 'scene' }, issues: [] });
  });

  it('needs format, id and a root, and no fields', () => {
    expect(codes(page({ format: 1 }))).toEqual(['format /format']);
    expect(codes(page({ id: '' }))).toEqual(['format /id']);
    expect(codes(page({ root: undefined }))).toEqual(['format /root']);
    expect(codes(page({ fields: [] }))).toEqual(['format /fields']);
    expect(loadDashboardJson('{').issues[0]?.severity).toBe('fatal');
  });

  it('names bindings, outputs and rules that use undeclared state', () => {
    const root = {
      component: 'a',
      input: { x: [{ $bind: 'nope' }], y: { $bind: 'genre', or: 1 } },
      output: { value: 'gone' },
      visible: { '==': [{ var: 'state.other' }, 1] },
    };
    expect(codes(page({ root }))).toEqual([
      'unknown-state /root/input/x/0',
      'bind /root/input/y',
      'unknown-state /root/output/value',
      'unknown-state /root/visible',
    ]);
  });

  it('rejects unknown operators and variables in rules', () => {
    const rooted = (visible: unknown) => page({ root: { component: 'a', visible } });
    expect(codes(rooted({ run: ['x'] }))).toEqual(['rule /root/visible']);
    expect(codes(rooted({ '!': { var: 'window.x' } }))).toEqual(['rule-variable /root/visible']);
  });

  it('checks components against their contract, without bound values', () => {
    const root = {
      component: 'str-feed',
      input: { limit: 'many', innerHTML: '<b>', tags: { $bind: 'genre' } },
      output: { value: 'genre' },
      children: [{ component: 'nope' }],
    };
    expect(codes(page({ root }), options)).toEqual([
      'unknown-input /root/input/innerHTML',
      'unknown-output /root/output/value',
      'component-input /root/input/limit',
      'unknown-component /root/children/0/component',
    ]);
  });

  it('leaves out what has the wrong shape and keeps the rest', () => {
    const root = { component: 'a', input: 'x', children: [{ slot: 'b' }, { component: 'c' }] };
    const { dashboard, issues } = loadDashboard(page({ root }));
    expect(dashboard?.root).toEqual({ component: 'a', children: [{ component: 'c' }] });
    expect(issues.map((i) => i.path)).toEqual(['/root/input', '/root/children/0']);
  });

  it('reports ids used twice and defaults outside their schema', () => {
    const root = { component: 'a', id: 'x', children: [{ component: 'b', id: 'x' }] };
    expect(codes(page({ root }))).toEqual(['duplicate-id /root/children/0']);
    const bad = loadDashboard(page({ state: { genre: { type: 'string', default: 3 } } }));
    expect(bad.issues[0]?.code).toBe('state-default');
    expect(bad.dashboard?.state).toEqual({ genre: { type: 'string' } });
  });

  it('stops at the limits', () => {
    const deep = (depth: number): object =>
      depth === 0 ? { component: 'a' } : { component: 'a', children: [deep(depth - 1)] };
    expect(loadDashboard(page({ root: deep(MAX_DASHBOARD_DEPTH) })).issues).toEqual([]);
    expect(loadDashboard(page({ root: deep(MAX_DASHBOARD_DEPTH + 5) })).issues[0]?.code).toBe(
      'too-large'
    );
    const wide = Array.from({ length: MAX_DASHBOARD_NODES * 2 }, () => ({ component: 'a' }));
    const { dashboard, issues } = loadDashboard(page({ root: { component: 'a', children: wide } }));
    expect(dashboard?.root?.children).toHaveLength(MAX_DASHBOARD_NODES - 1);
    expect(issues.map((i) => i.code)).toEqual(['too-large']);
  });
});

describe('mergeDashboards', () => {
  it("adds state and metadata by key and takes the child's root, if it has one", () => {
    const parent = loadDashboard(page({ metadata: { name: 'Parent', description: 'D' } }));
    const child = loadDashboard({
      format: 2,
      id: 'mine',
      version: '1',
      extends: '30078:x:stufftr:scene',
      metadata: { name: 'Mine' },
      state: { city: { type: 'string' } },
    });
    expect(child.issues).toEqual([]);
    const merged = mergeDashboards(child.dashboard as Dashboard, [parent.dashboard as Dashboard]);
    expect(merged.issues).toEqual([]);
    expect(merged.dashboard).toMatchObject({
      id: 'mine',
      metadata: { name: 'Mine', description: 'D' },
      root: { component: 'str-split' },
    });
    expect(Object.keys(merged.dashboard?.state ?? {})).toEqual(['genre', 'city']);
    expect(merged.dashboard?.extends).toBeUndefined();
  });
});
