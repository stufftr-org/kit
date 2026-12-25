import { compareComponentVersions, type Envelope } from '@stufftr/manifest/envelope';
import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { registerPropsMigration } from '@stufftr/plugins/propsMigrations';
import { afterEach, describe, expect, it } from 'vitest';
import { checkManifest } from './checkManifest';
import { migrateEnvelope, recordComponentVersions } from './componentVersions';
import { loadForRender } from './load';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

/** A dummy component at 0.3: 0.1 had `maximum`, 0.2 renamed it `max`, 0.3 renamed `label` `title` */
function gauge(version = '0.3') {
  stops.push(
    registerComponent({
      id: 'test-gauge',
      version,
      tagName: 'test-gauge',
      input: strictInput({ max: { type: 'number' }, title: { type: 'string' } }),
    })
  );
}

function migrations() {
  const steps: string[] = [];
  stops.push(
    registerPropsMigration('StrTestGauge', {
      from: '0.1',
      to: '0.2',
      migrate: ({ maximum, ...rest }) => {
        steps.push('0.1');
        return { ...rest, max: maximum };
      },
    }),
    registerPropsMigration('StrTestGauge', {
      from: '0.2',
      to: '0.3',
      migrate: ({ label, ...rest }) => {
        steps.push('0.2');
        return { ...rest, title: label };
      },
    })
  );
  return steps;
}

const page = (props: Record<string, unknown>, components?: Record<string, string>): Envelope =>
  ({
    id: 'gauges',
    version: '1.0.0',
    ...(components ? { components } : {}),
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'gauge',
          elements: { gauge: { type: 'StrTestGauge', props, children: [] } },
        },
      },
    ],
  }) as Envelope;

const propsOf = (loaded: Awaited<ReturnType<typeof loadForRender>>) =>
  loaded.spec?.elements.gauge?.props;

describe('component versions (ADR-0024)', () => {
  it('migrates props from the recorded version up to the current one before drawing', async () => {
    gauge();
    const steps = migrations();
    // No `components`: written for 0.1
    const loaded = await loadForRender(page({ maximum: 10, label: 'Speed' }));
    expect(steps).toEqual(['0.1', '0.2']);
    expect(propsOf(loaded)).toEqual({ max: 10, title: 'Speed' });
    expect(loaded.issues).toEqual([]);
    // Written for 0.2: only the last step
    steps.length = 0;
    const two = await loadForRender(page({ max: 5, label: 'Load' }, { StrTestGauge: '0.2' }));
    expect(steps).toEqual(['0.2']);
    expect(propsOf(two)).toEqual({ max: 5, title: 'Load' });
  });

  it('checks the migrated props against the current contract', async () => {
    gauge();
    migrations();
    const checked = await checkManifest(page({ maximum: 10, label: 'Speed' }));
    expect(checked.issues).toEqual([]);
    // Without the migrations, the old props don't fit the contract
    for (const stop of stops.splice(1)) stop();
    const old = await checkManifest(page({ maximum: 10, label: 'Speed' }));
    expect(old.issues.map((issue) => issue.code)).toContain('component-migration');
    expect(old.issues.length).toBeGreaterThan(1);
  });

  it('leaves the props as written when a step is missing or fails, with a warning', async () => {
    gauge('0.2');
    stops.push(
      registerPropsMigration('StrTestGauge', {
        from: '0.1',
        to: '0.2',
        migrate: () => {
          throw new Error('broken');
        },
      })
    );
    const loaded = await loadForRender(page({ maximum: 10 }));
    expect(propsOf(loaded)).toEqual({ maximum: 10 });
    expect(loaded.issues).toEqual([
      {
        severity: 'warning',
        code: 'component-migration',
        path: '/body/0/spec/elements/gauge',
        detail: 'StrTestGauge 0.1 → 0.2: broken',
      },
    ]);
  });

  it('draws props written for a newer version as they are, with a warning', async () => {
    gauge('0.2');
    const loaded = await loadForRender(page({ max: 1, unit: 'km' }, { StrTestGauge: '0.3' }));
    expect(propsOf(loaded)).toEqual({ max: 1, unit: 'km' });
    expect(loaded.issues).toEqual([
      {
        severity: 'warning',
        code: 'component-newer',
        path: '/components/StrTestGauge',
        detail: 'StrTestGauge 0.3 > 0.2',
      },
    ]);
  });

  it('leaves manifests of unchanged components and unknown types alone', () => {
    const written = page({ maximum: 1 }, { StrSomethingElse: '0.4' });
    const same = migrateEnvelope(written, (type) => (type === 'StrTestGauge' ? '0.1' : undefined));
    expect(same.envelope).toBe(written);
    expect(same.issues).toEqual([]);
  });

  it('records only the types above 0.1 when written', () => {
    const versions = (type: string) => ({ StrTestGauge: '0.3', StrText: '0.1' })[type];
    const written = page({ max: 1 });
    expect(recordComponentVersions(written, versions)).toEqual({
      ...written,
      components: { StrTestGauge: '0.3' },
    });
    expect(Object.keys(recordComponentVersions(written, versions))).toEqual([
      'id',
      'version',
      'components',
      'body',
    ]);
    // Nothing above 0.1: the same envelope, byte for byte
    const plain = page({ max: 1 });
    expect(recordComponentVersions(plain, () => '0.1')).toBe(plain);
    // A recorded type without a contract here keeps its version; a stale 0.1 goes
    const kept = page({ max: 1 }, { StrTestGauge: '0.1' });
    expect(recordComponentVersions(kept, () => undefined)).toEqual(page({ max: 1 }));
    const unknown = page({ max: 1 }, { StrTestGauge: '0.2' });
    expect(recordComponentVersions(unknown, () => undefined)).toBe(unknown);
  });

  it('validates the key, and extends merges it per type (the child wins)', () => {
    for (const bad of [
      { StrStars: 2 },
      { StrStars: 'v2' },
      { StrStars: '0.' },
      { 'str-stars': '0.2' },
    ]) {
      const loaded = loadEnvelope(page({}, bad as unknown as Record<string, string>));
      expect(loaded.issues[0]).toMatchObject({ severity: 'fatal', code: 'schema' });
    }
    const parent = page({}, { StrTestGauge: '0.2', StrStars: '0.2' });
    const child = {
      id: 'mine',
      extends: 'gauges',
      components: { StrTestGauge: '0.3', StrMap: '0.2' },
    };
    const loaded = loadEnvelope(child, { parents: [parent] });
    expect(loaded.envelope?.components).toEqual({
      StrTestGauge: '0.3',
      StrStars: '0.2',
      StrMap: '0.2',
    });
  });

  it('compares versions as numbers, 0.10 after 0.9', () => {
    expect(compareComponentVersions('0.10', '0.9')).toBeGreaterThan(0);
    expect(compareComponentVersions('0.1', '0.1')).toBe(0);
    expect(compareComponentVersions('0.2', '1.0')).toBeLessThan(0);
    expect(() =>
      registerPropsMigration('StrTestGauge', { from: '0.2', to: '0.1', migrate: (p) => ({ ...p }) })
    ).toThrow();
  });
});
