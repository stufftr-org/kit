import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { actionsAt, actionsFor, registerAction } from './actions';
import { getComponent } from './components';
import { getField, loadFieldsFor, registerField } from './fields';
import { addSort, registerAll } from './registerAll';
import { registerView, viewForKind, viewForLink } from './views';

const manifest = (uiPlugin: string, id = 'm'): NostrPostManifest =>
  ({
    id,
    version: '1',
    fields: [{ id: 'f', label: 'F', uiPlugin }],
  }) as unknown as NostrPostManifest;

describe('fields', () => {
  it('load a stub when a manifest uses it, and its full registration wins', async () => {
    let loads = 0;
    const stop = registerField({
      id: 'test-stub',
      type: 'number',
      load: async () => {
        loads++;
        registerField({ id: 'test-stub', type: 'number', inputTagName: 'test-input' });
      },
    });
    await loadFieldsFor(manifest('test-stub'));
    await loadFieldsFor(manifest('test-stub'));
    expect(loads).toBe(1);
    expect(getField('test-stub')?.inputTagName).toBe('test-input');
    stop();
  });

  it('leave a field without a stub as it is', async () => {
    await expect(loadFieldsFor(manifest('test-missing'))).resolves.toBeUndefined();
    expect(getField('test-missing')).toBeUndefined();
  });
});

describe('views', () => {
  it('give the newest view for a target', () => {
    const a = registerView({ id: 'a', target: { kinds: [31923] }, tagName: 'view-a' });
    const b = registerView({ id: 'b', target: { kinds: [31923] }, tagName: 'view-b' });
    registerView({ id: 'l', target: { link: (url) => url.includes('test') }, tagName: 'view-l' });
    expect(viewForKind(31923)?.tagName).toBe('view-b');
    b();
    expect(viewForKind(31923)?.tagName).toBe('view-a');
    expect(viewForLink('https://test.example')?.id).toBe('l');
    a();
    expect(viewForKind(31923)).toBeUndefined();
  });
});

describe('actions', () => {
  it('are offered at their place, for the manifests they match', () => {
    const stop = registerAction({
      id: 'test-save',
      place: 'event-header',
      tagName: 'test-save',
      matches: (m) => m.id === 'lists',
    });
    expect(actionsAt('event-header').map((a) => a.id)).toContain('test-save');
    expect(actionsAt('event-menu').map((a) => a.id)).not.toContain('test-save');
    expect(actionsFor('event-header', manifest('x', 'lists'))).toHaveLength(1);
    expect(actionsFor('event-header', manifest('x', 'other'))).toHaveLength(0);
    stop();
  });
});

describe('registerAll', () => {
  it('passes plugins as data to their sorts, and skips unknown sorts', () => {
    const methods: string[] = [];
    addSort<{ id: string }>('test-method', (item) => {
      methods.push(item.id);
      return () => methods.splice(methods.indexOf(item.id), 1);
    });
    const stop = registerAll([
      { sort: 'component', id: 'test-card', tagName: 'test-card' },
      { sort: 'test-method', id: 'cash' },
      { sort: 'unknown', id: 'skipped' },
    ]);
    expect(getComponent('test-card')?.tagName).toBe('test-card');
    expect(methods).toEqual(['cash']);
    stop();
    expect(getComponent('test-card')).toBeUndefined();
    expect(methods).toEqual([]);
  });
});
