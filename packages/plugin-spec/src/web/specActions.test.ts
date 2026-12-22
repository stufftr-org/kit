// @vitest-environment happy-dom
/** The spec field's warnings about changed components and its Migrate (Q40.2 on #560, Q32 on #698) */

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { registerPropsMigration } from '@stufftr/plugins/propsMigrations';
import { manifestForm } from '@stufftr/render/manifestForm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import '../web';
import type { StrSpecInput } from './specField';

const stops: (() => void)[] = [];
beforeEach(() => {
  // A dummy component at 0.2: 0.1 called `max` `maximum`
  stops.push(
    registerComponent({
      id: 'test-gauge',
      version: '0.2',
      tagName: 'test-gauge',
      input: strictInput({ max: { type: 'number' } }),
    })
  );
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** A body written for 0.1 of the gauge (the manifest records no `components`) */
const written = (props: Record<string, unknown> = { maximum: 5 }) => [
  {
    format: 'json-render@0.24',
    spec: {
      root: 'page',
      elements: {
        page: { type: 'StrSection', props: {}, children: ['gauge'] },
        gauge: { type: 'StrTestGauge', props, children: [] },
      },
    },
  },
];

/** The manifest form's values for these keys: the field makes the manifest from them */
const formValues = (keys: Record<string, unknown>) => manifestForm(keys).values;
const FORM_FIELD = {
  id: 'body',
  type: 'object[]',
  mapTo: [],
  input: { form: manifestForm().nodes },
};

async function opened(keys: Record<string, unknown> = { id: 'a', version: '1' }) {
  const formData = formValues(keys);
  const input = document.createElement('str-spec-input') as StrSpecInput;
  input.field = FORM_FIELD as never;
  const warnings: string[][] = [];
  const sent: unknown[] = [];
  input.addEventListener('str-field-issues', (e) =>
    warnings.push((e as CustomEvent<{ warnings: string[] }>).detail.warnings)
  );
  input.addEventListener('str-value-changed', (e) =>
    sent.push((e as CustomEvent<{ value: unknown }>).detail.value)
  );
  input.formData = formData;
  input.value = written();
  document.body.append(input);
  await input.updateComplete;
  return {
    input,
    warnings: () => warnings.at(-1) ?? [],
    sent,
    migrate: () => input.shadowRoot?.querySelector<HTMLButtonElement>('button.migrate'),
  };
}

describe('<str-spec-input>: components changed since it was opened', () => {
  it('warns about a component written for an older version, not a current one', async () => {
    const { warnings, migrate } = await opened();
    expect(warnings()).toEqual([
      'StrTestGauge has changed since this manifest was written (version 0.1 → 0.2): check and test it before publishing.',
    ]);
    // No migration registered: no button
    expect(migrate()).toBeNull();
    document.body.replaceChildren();
    const current = await opened({ id: 'a', version: '1', components: { StrTestGauge: '0.2' } });
    expect(current.warnings()).toEqual([]);
  });

  it('stops warning once the author changed those elements', async () => {
    const { input, warnings } = await opened();
    // The author's change comes from the editor (`str-spec-change`)
    const editor = input.shadowRoot?.querySelector('str-spec-editor');
    editor?.dispatchEvent(
      new CustomEvent('str-spec-change', { detail: { manifest: { body: written({ max: 5 }) } } })
    );
    await input.updateComplete;
    expect(warnings()).toEqual([]);
  });

  it('migrates on request: the props are rewritten and the warning goes away', async () => {
    stops.push(
      registerPropsMigration('StrTestGauge', {
        from: '0.1',
        to: '0.2',
        migrate: ({ maximum, ...rest }) => ({ ...rest, max: maximum }),
      })
    );
    const { input, warnings, migrate, sent } = await opened();
    migrate()?.click();
    await input.updateComplete;
    const body = sent.at(-1) as ReturnType<typeof written>;
    expect(body[0]?.spec.elements.gauge.props).toEqual({ max: 5 });
    expect(warnings()).toEqual([]);
  });

  it('counts a body given from outside (loaded, pasted as JSON) as opening it', async () => {
    const { input, warnings } = await opened({
      id: 'a',
      version: '1',
      components: { StrTestGauge: '0.2' },
    });
    expect(warnings()).toEqual([]);
    // The post's other values say the body was written for 0.1, given anew
    input.formData = formValues({ id: 'a', version: '1' });
    input.value = written();
    await input.updateComplete;
    expect(warnings()).toHaveLength(1);
  });
});
