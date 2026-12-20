// @vitest-environment happy-dom
/** <str-dashboard-composer> and components changed since a manifest was written (Q32 on #698) */

// happy-dom has no ElementInternals, which Ignite's splitter (the composer's layout) sets up
if (!('attachInternals' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
    value: () => ({ states: new Set(), setFormValue() {}, setValidity() {} }),
  });
}

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { registerPropsMigration } from '@stufftr/plugins/propsMigrations';
import type { StrConfirmDialog } from '@stufftr/ui/web/confirm-dialog';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '@stufftr/render/renderComponents';
import '../components';
import './dashboardComposer';
import type { StrDashboardComposer } from './dashboardComposer';

const stops: (() => void)[] = [];
beforeEach(() => {
  // A dummy component at version 2: version 1 called `max` `maximum`
  stops.push(
    registerComponent({
      id: 'test-gauge',
      version: 2,
      tagName: 'test-gauge',
      input: strictInput({ max: { type: 'number' } }),
    })
  );
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const migration = () =>
  stops.push(
    registerPropsMigration('StrTestGauge', {
      from: 1,
      migrate: ({ maximum, ...rest }) => ({ ...rest, max: maximum }),
    })
  );

/** Written for version 1 of the gauge (no `components`), beside a feed of the current version */
const written = () => ({
  id: 'a',
  version: '1',
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSplit', props: {}, children: [], slots: { start: ['gauge', 'feed'] } },
          gauge: { type: 'StrTestGauge', props: { maximum: 5 }, children: [] },
          feed: { type: 'StrFeed', props: { kinds: [1] }, children: [] },
        },
      },
    },
  ],
});

const settle = async (el: StrDashboardComposer) => {
  await el.updateComplete;
  await el.checked;
  await el.updateComplete;
};

async function opened(manifest: unknown) {
  const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
  el.pubkey = 'b'.repeat(64);
  document.body.append(el);
  el.manifest = manifest;
  await settle(el);
  const root = el.shadowRoot as ShadowRoot;
  const submits: CustomEvent[] = [];
  el.addEventListener('str-post-submit', (e) => submits.push(e as CustomEvent));
  return {
    el,
    submits,
    warnings: () => [...root.querySelectorAll('.outdated .str-message')].map((w) => w.textContent),
    migrate: () => root.querySelector<HTMLButtonElement>('button.migrate'),
    publish: () => root.querySelector<HTMLButtonElement>('[part~=primary]'),
    dialog: () => root.querySelector('str-confirm-dialog') as StrConfirmDialog,
  };
}

const gaugeProps = (el: StrDashboardComposer) =>
  JSON.parse(el._text).body[0].spec.elements.gauge.props;

describe('<str-dashboard-composer>: components changed since it was written', () => {
  it('warns when it opens a manifest written for an older version, not for current ones', async () => {
    const { warnings, migrate } = await opened(written());
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toContain(
      'StrTestGauge has changed since this manifest was written (version 1 → 2): check and test it before publishing.'
    );
    // No migration registered: no button
    expect(migrate()).toBeNull();

    const current = { ...written(), components: { StrTestGauge: 2 } };
    expect((await opened(current)).warnings()).toEqual([]);
  });

  it('asks before publishing only while those elements are unchanged', async () => {
    const { el, submits, publish, dialog } = await opened(written());
    publish()?.click();
    await settle(el);
    expect(submits).toEqual([]);
    expect(dialog().open).toBe(true);
    expect(dialog().message).toContain('StrTestGauge has changed');
    // Confirmed: published with the current versions
    dialog().dispatchEvent(new CustomEvent('str-confirm'));
    await settle(el);
    await new Promise((done) => setTimeout(done));
    expect(submits).toHaveLength(1);
    expect(submits[0]?.detail.manifest.components).toEqual({ StrTestGauge: 2 });
    expect(dialog().open).toBe(false);

    // The author changed the gauge's props: no question
    el._setText(JSON.stringify(written()).replace('"maximum":5', '"max":5'));
    await settle(el);
    publish()?.click();
    await new Promise((done) => setTimeout(done));
    expect(dialog().open).toBe(false);
    expect(submits).toHaveLength(2);
  });

  it('migrates on request: the props are rewritten and the warning goes away', async () => {
    migration();
    const { el, warnings, migrate, publish, dialog, submits } = await opened(written());
    expect(warnings()).toHaveLength(1);
    expect(gaugeProps(el)).toEqual({ maximum: 5 });
    migrate()?.click();
    await settle(el);
    expect(gaugeProps(el)).toEqual({ max: 5 });
    expect(JSON.parse(el._text).components).toEqual({ StrTestGauge: 2 });
    expect(warnings()).toEqual([]);
    publish()?.click();
    await new Promise((done) => setTimeout(done));
    expect(dialog().open).toBe(false);
    expect(submits).toHaveLength(1);
  });

  /** Pastes `text` into the JSON box over the selection `[start, end)`, as the browser does */
  async function paste(el: StrDashboardComposer, text: string, start: number, end?: number) {
    const area = el.shadowRoot?.querySelector('textarea') as HTMLTextAreaElement;
    area.setSelectionRange(start, end ?? area.value.length);
    area.dispatchEvent(new Event('paste'));
    area.value = area.value.slice(0, start) + text + area.value.slice(end ?? area.value.length);
    area.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' }));
    el._check();
    await settle(el);
  }

  it('counts a paste that replaces the whole text as opening a manifest (Q33)', async () => {
    const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
    el.pubkey = 'b'.repeat(64);
    document.body.append(el);
    await settle(el);
    const root = el.shadowRoot as ShadowRoot;
    const warnings = () => root.querySelectorAll('.outdated .str-message');
    expect(warnings()).toHaveLength(0);
    // Over all of the example: warned, and Publish asks
    await paste(el, JSON.stringify(written()), 0);
    expect(warnings()).toHaveLength(1);
    root.querySelector<HTMLButtonElement>('[part~=primary]')?.click();
    await settle(el);
    expect((root.querySelector('str-confirm-dialog') as StrConfirmDialog).open).toBe(true);
  });

  it('measures a paste into part of the text from the manifest opened before', async () => {
    const { el, warnings } = await opened({ ...written(), components: { StrTestGauge: 2 } });
    // The text is now one written for version 1, but pasted over part of it: not opened
    const old = JSON.stringify(written());
    await paste(el, old, 0, el._text.length - 1);
    await paste(el, '', old.length, el._text.length);
    expect(JSON.parse(el._text)).toEqual(written());
    expect(warnings()).toEqual([]);
  });
});
