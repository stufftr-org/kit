import { registerPropsMigration } from '@stufftr/plugins/propsMigrations';
import { afterEach, describe, expect, it } from 'vitest';
import type { VersionOf } from './componentVersions';
import {
  canMigrateComponent,
  migrateComponent,
  outdatedComponents,
  unchangedOutdated,
} from './outdatedComponents';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

/** The app's versions: a dummy gauge at 0.2, the rest at 0.1 */
const versions: VersionOf = (type) =>
  ({ StrTestGauge: '0.2', StrText: '0.1', StrPost: '0.1' })[type as 'StrTestGauge'];

const page = (gauge: Record<string, unknown>, components?: Record<string, string>) => ({
  id: 'gauges',
  version: '1.0.0',
  ...(components ? { components } : {}),
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['gauge', 'note'] },
          gauge: { type: 'StrTestGauge', props: gauge, children: [] },
          note: { type: 'StrText', props: { label: 'Note' }, children: [] },
          other: { type: 'StrUnknown', props: {}, children: [] },
        },
      },
    },
  ],
});

/** 0.1 had `maximum`, 0.2 calls it `max` */
const migration = () =>
  stops.push(
    registerPropsMigration('StrTestGauge', {
      from: '0.1',
      to: '0.2',
      migrate: ({ maximum, ...rest }) => ({ ...rest, max: maximum }),
    })
  );

describe('outdated components (Q32 on #698)', () => {
  it('leaves out a type that uses nothing of what changed', () => {
    stops.push(
      registerPropsMigration('StrTestGauge', {
        from: '0.1',
        to: '0.2',
        migrate: ({ maximum, ...rest }) =>
          maximum === undefined ? rest : { ...rest, max: maximum },
      })
    );
    expect(outdatedComponents(page({ value: 1 }), versions)).toEqual([]);
    expect(outdatedComponents(page({ maximum: 5 }), versions)).toHaveLength(1);
  });

  it('lists the types recorded older than the app’s, absent counting as 0.1', () => {
    expect(outdatedComponents(page({ maximum: 5 }), versions)).toEqual([
      { type: 'StrTestGauge', recorded: '0.1', current: '0.2' },
    ]);
    expect(outdatedComponents(page({ max: 5 }, { StrTestGauge: '0.2' }), versions)).toEqual([]);
    expect(outdatedComponents(page({ max: 5 }, { StrTestGauge: '0.3' }), versions)).toEqual([]);
    expect(outdatedComponents('not a manifest', versions)).toEqual([]);
  });

  it('warns again before publishing only while those elements are unchanged', () => {
    const opened = page({ maximum: 5 });
    // Another element changed: still outdated
    const other = structuredClone(opened);
    const [part] = other.body;
    if (part) part.spec.elements.note.props.label = 'Changed';
    expect(unchangedOutdated(opened, other, versions).map((o) => o.type)).toEqual(['StrTestGauge']);
    // Same props, other key order: unchanged
    expect(unchangedOutdated(opened, page({ maximum: 5 }), versions)).toHaveLength(1);
    // The author changed the gauge's props: no warning
    expect(unchangedOutdated(opened, page({ max: 5 }), versions)).toEqual([]);
    // Recorded current now: no warning
    expect(
      unchangedOutdated(opened, page({ maximum: 5 }, { StrTestGauge: '0.2' }), versions)
    ).toEqual([]);
  });

  it('migrates a type’s props in the text on request, and records its version', () => {
    const [outdated] = outdatedComponents(page({ maximum: 5, title: 'Speed' }), versions);
    if (!outdated) throw new Error('not outdated');
    expect(canMigrateComponent(outdated)).toBe(false);
    expect(migrateComponent(page({ maximum: 5 }), outdated).success).toBe(false);
    migration();
    expect(canMigrateComponent(outdated)).toBe(true);
    const opened = page({ maximum: 5, title: 'Speed' });
    const migrated = migrateComponent(opened, outdated);
    if (!migrated.success) throw migrated.error;
    const elements = migrated.data.body[0]?.spec.elements;
    expect(elements?.gauge?.props).toEqual({ max: 5, title: 'Speed' });
    expect(elements?.note?.props).toEqual({ label: 'Note' });
    expect(migrated.data.components).toEqual({ StrTestGauge: '0.2' });
    expect(Object.keys(migrated.data)).toEqual(['id', 'version', 'components', 'body']);
    // Given unchanged
    expect(opened.body[0]?.spec.elements.gauge.props).toEqual({ maximum: 5, title: 'Speed' });
    expect(outdatedComponents(migrated.data, versions)).toEqual([]);
    expect(unchangedOutdated(opened, migrated.data, versions)).toEqual([]);
  });
});
