// @vitest-environment happy-dom
import { fieldActions } from '@stufftr/plugins/actions';
import { getField } from '@stufftr/plugins/fields';
import { describe, expect, it } from 'vitest';

describe('ensurePluginsForManifest', () => {
  it("loads a stub's web entry, keeping the data its main entry registered", async () => {
    // e.g. a manifest built with listField() from @stufftr/list, and the list's stub
    await import('@stufftr/list');
    await import('@stufftr/list/stub');
    expect(getField('list')?.inputTagName).toBeUndefined();
    expect(fieldActions('list', { trigger: 'afterPublish' }).map((a) => a.id)).toEqual([
      'list-save',
    ]);

    const { ensurePluginsForManifest } = await import('./pluginAutoLoad');
    await ensurePluginsForManifest({
      id: 'm',
      version: '1',
      fields: [
        { id: 'l', type: 'string[]', uiPlugin: 'list', mapTo: [{ kind: 1, target: 'tag' }] },
      ],
    });
    expect(getField('list')?.inputTagName).toBe('str-list-input');
  });

  it('leaves a field without a stub as it is', async () => {
    const { ensurePluginsForManifest } = await import('./pluginAutoLoad');
    await ensurePluginsForManifest({
      id: 'm',
      version: '1',
      fields: [
        { id: 's', type: 'number', uiPlugin: 'unknown', mapTo: [{ kind: 1, target: 'tag' }] },
      ],
    });
    expect(getField('unknown')).toBeUndefined();
  });
});
