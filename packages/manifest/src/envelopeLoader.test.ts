import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import type { Envelope } from './envelope';
import { MAX_SPEC_DEPTH, MAX_SPEC_ELEMENTS, pickBody } from './envelope';
import { loadEnvelope, loadEnvelopeJson, resolveEnvelope } from './envelopeLoader';
import { mergeEnvelopes } from './envelopeMerge';
import { ruleErrors } from './manifestRules';
import type { NostrPostManifest } from './types';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const review = () => copy(reviewManifest) as unknown as Envelope;
const gig = () => copy(gigManifest) as unknown as Envelope;
const serious = <T extends { severity: string }>(issues: readonly T[]) =>
  issues.filter((issue) => issue.severity === 'fatal' || issue.severity === 'event');
const codes = (issues: readonly { code: string; path: string }[]) =>
  issues.map((i) => `${i.code} ${i.path}`);
const elements = (envelope: Envelope) => envelope.body[0]?.spec.elements ?? {};

describe('the examples of #691', () => {
  it('loads the review: one field list, its rules post-wide', () => {
    const loaded = loadEnvelope(review());
    expect(serious(loaded.issues)).toEqual([]);
    expect(loaded.fields.map((f) => [f.id, f.type, f.uiPlugin])).toEqual([
      ['venue', 'string[]', 'venue'],
      ['rating', 'number', 'stars'],
      ['text', 'string', 'markdown'],
    ]);
    expect(loaded.fields[1]).toMatchObject({
      required: true,
      metadata: { label: 'Rating' },
      input: { value: { schema: { type: 'number', minimum: 1, maximum: 5 } } },
      mapTo: [{ kind: 30078, target: 'content', path: 'rating' }],
    });
    expect(loaded.post?.rules).toEqual([
      {
        id: 'lowRatingNeedsText',
        check: { or: [{ '>': [{ var: 'rating' }, 2] }, { '!!': { var: 'text' } }] },
        metadata: { message: 'Say why, for a low rating' },
      },
    ]);
    expect(loaded.output).toEqual({ events: [{ kind: 30078, requiredTags: ['d', 'a'] }] });
  });

  it('loads the gig: the envelope’s contract spread into its element, a group’s fields inside it', () => {
    const loaded = loadEnvelope(gig());
    expect(JSON.stringify(serious(loaded.issues))).toEqual('[]');
    expect(loaded.envelope?.body[0]?.spec.elements.price?.props).toMatchObject({
      label: 'Price',
      type: 'number',
      mapTo: [{ kind: 31923, target: 'tag', tagName: 'price' }],
    });
    expect(loaded.fields.map((f) => f.id)).toEqual(['lineup', 'price', 'currency']);
    expect(loaded.fields[0]?.input?.fields?.map((f) => [f.id, f.uiPlugin])).toEqual([
      ['band', 'entity'],
      ['time', 'text'],
    ]);
    expect(loaded.fields[2]?.input?.options).toHaveLength(3);
  });

  it('loads the scene as a dashboard: no post, no fields', () => {
    const loaded = loadEnvelope(copy(sceneManifest));
    expect(serious(loaded.issues)).toEqual([]);
    expect(loaded.post).toBeUndefined();
    expect(loaded.fields).toEqual([]);
  });

  it('checks a rule once before publishing, whether no field or two fields name it', () => {
    const named = (manifest: Envelope, ids: string[]) => {
      for (const [id, element] of Object.entries(elements(manifest))) {
        const props = element.props as Record<string, unknown>;
        if (ids.includes(id))
          props.checks = [{ type: 'rule', args: { name: 'lowRatingNeedsText' } }];
        else if (id !== 'post') delete props.checks;
      }
      return loadEnvelope(manifest).post as NostrPostManifest;
    };
    const low = { venue: ['30818:x:y'], rating: 1 };
    for (const post of [named(review(), []), named(review(), ['rating', 'text'])]) {
      expect(post.rules?.map((r) => r.id)).toEqual(['lowRatingNeedsText']);
      // Also when a field that shows it is empty
      expect(ruleErrors(post, low)).toEqual([
        { field: '', message: 'Say why, for a low rating', code: 'RULE' },
      ]);
      expect(ruleErrors(post, { ...low, text: 'Too loud' })).toEqual([]);
    }
  });

  it('takes rules written in the post', () => {
    const manifest = review();
    (elements(manifest).post?.props as Record<string, unknown>).rules = [
      'lowRatingNeedsText',
      { id: 'notTooLow', check: { '>=': [{ var: 'rating' }, 1] }, message: 'At least one' },
    ];
    const loaded = loadEnvelope(manifest);
    expect(serious(loaded.issues)).toEqual([]);
    expect(loaded.post?.rules?.map((r) => r.id)).toEqual(['lowRatingNeedsText', 'notTooLow']);
  });

  it('reads templates in json-render’s syntax as the coordinator’s', () => {
    const manifest = review();
    // biome-ignore lint/suspicious/noTemplateCurlyInString: json-render's template syntax, as data
    const template = 'Review of ${venue}: ${rating}/5';
    (elements(manifest).post?.props as Record<string, unknown>).alt = template;
    expect(loadEnvelope(manifest).post?.alt).toBe('Review of {venue}: {rating}/5');
  });

  it('loads from JSON text', () => {
    expect(loadEnvelopeJson(JSON.stringify(reviewManifest)).fields).toHaveLength(3);
    expect(loadEnvelopeJson('{').issues[0]).toMatchObject({ severity: 'fatal', code: 'format' });
  });
});

describe('picking a body', () => {
  const entry = (format: string) => ({
    format,
    spec: { root: 'a', elements: { a: { type: 'X' } } },
  });
  const body = [entry('other@1'), entry('json-render@0.23'), entry('json-render@0.24')];

  it('takes the app’s most preferred format, its preferred version first', () => {
    expect(pickBody(body, [{ name: 'json-render', versions: ['0.24', '0.23'] }])?.index).toBe(2);
    expect(pickBody(body, [{ name: 'json-render', versions: ['0.25', '0.23'] }])?.index).toBe(1);
    expect(
      pickBody(body, [
        { name: 'nope', versions: ['1'] },
        { name: 'other', versions: ['1'] },
      ])?.index
    ).toBe(0);
  });

  it('is fatal when none fits', () => {
    const loaded = loadEnvelope(review(), {
      formats: [{ name: 'json-render', versions: ['0.30'] }],
    });
    expect(loaded.issues).toContainEqual(
      expect.objectContaining({ severity: 'fatal', code: 'body-format' })
    );
  });
});

describe('must-fail manifests', () => {
  it('rejects what isn’t an envelope', () => {
    expect(loadEnvelope({ format: 2, id: 'x', fields: [] }).issues[0]).toMatchObject({
      code: 'format',
    });
    const noVersion = review() as Partial<Envelope>;
    delete noVersion.version;
    expect(loadEnvelope(noVersion).issues[0]).toMatchObject({ severity: 'fatal', code: 'schema' });
  });

  it('rejects a rule name nothing defines', () => {
    const manifest = review();
    (elements(manifest).post?.props as Record<string, unknown>).rules = ['nope'];
    expect(codes(loadEnvelope(manifest).issues)).toContain(
      'rule-unknown /body/0/spec/elements/post/props/rules'
    );
  });

  it('rejects a template written as a string, or without a mode (#698)', () => {
    const withAlt = (alt: unknown) => {
      const manifest = review();
      (elements(manifest).post?.props as Record<string, unknown>).alt = alt;
      return serious(loadEnvelope(manifest).issues).map((i) => i.path);
    };
    const pattern = ['Review: $', '{text}'].join('');
    expect(withAlt({ pattern, mode: 'text' })).toEqual([]);
    expect(withAlt(pattern)).toContain('/body/0/spec/elements/post/props/alt');
    expect(withAlt({ pattern })).toContain('/body/0/spec/elements/post/props/alt');
  });

  it('rejects a contract written inline and in fields', () => {
    const manifest = gig();
    (elements(manifest).price?.props as Record<string, unknown>).mapTo = [];
    expect(codes(loadEnvelope(manifest).issues)).toContain(
      'contract-twice /body/0/spec/elements/price/props/mapTo'
    );
  });

  it('rejects inline contracts with more than one body', () => {
    const manifest = review();
    manifest.body.push({
      ...copy(manifest.body[0] as Envelope['body'][number]),
      format: 'json-render@0.23',
    });
    expect(codes(loadEnvelope(manifest).issues)).toContain(
      'contract-inline /body/0/spec/elements/rating/props'
    );
  });

  it('reports a fields entry with no element', () => {
    const manifest = gig();
    manifest.fields?.push({ id: 'ghost', type: 'string' });
    expect(codes(loadEnvelope(manifest).issues)).toContain('field-unused /fields/1');
  });

  it('reports a contract’s problems at the element', () => {
    const manifest = review();
    const props = elements(manifest).text?.props as Record<string, unknown>;
    props.schema = { type: 'string', pattern: '(a+)+$' };
    props.mapTo = [{ kind: 'note', target: 'content' }];
    const issues = loadEnvelope(manifest).issues;
    expect(codes(issues)).toContain(
      'schema-pattern /body/0/spec/elements/text/props/schema/pattern'
    );
    expect(
      issues.some(
        (i) => i.severity === 'event' && i.path.startsWith('/body/0/spec/elements/text/props/mapTo')
      )
    ).toBe(true);
  });

  it('rejects a spec over the limits', () => {
    const manifest = review();
    const many = elements(manifest);
    for (let i = 0; i <= MAX_SPEC_ELEMENTS; i++) many[`e${i}`] = { type: 'StrText' };
    expect(loadEnvelope(manifest).issues).toContainEqual(
      expect.objectContaining({ severity: 'fatal', code: 'too-large' })
    );
    expect(loadEnvelopeJson(' '.repeat(200_001)).issues[0]).toMatchObject({ code: 'too-large' });
  });

  it('rejects a spec nested too deep', () => {
    const manifest = review();
    const all = elements(manifest);
    for (let i = 0; i < 40; i++) all[`d${i}`] = { type: 'StrTabs', children: [`d${i + 1}`] };
    all.post?.children?.push('d0');
    expect(loadEnvelope(manifest).issues).toContainEqual(
      expect.objectContaining({ code: 'too-deep' })
    );
  });

  it('checks an element placed twice along its deepest path', () => {
    const manifest = review();
    const all = elements(manifest);
    // `d0` sits right under the post, and again at the end of a chain: only there is `d1` too deep
    const last = MAX_SPEC_DEPTH - 2;
    for (let i = 1; i < last; i++) all[`c${i}`] = { type: 'StrTabs', children: [`c${i + 1}`] };
    all[`c${last}`] = { type: 'StrTabs', children: ['d0'] };
    all.d0 = { type: 'StrTabs', children: ['d1'] };
    all.d1 = { type: 'StrText' };
    all.post?.children?.unshift('d0', 'c1');
    expect(loadEnvelope(manifest).issues).toContainEqual(
      expect.objectContaining({ code: 'too-deep' })
    );
  });
});

describe('extends', () => {
  const child = (over: Record<string, unknown>) =>
    ({ id: 'my-review', version: '1.0.0', extends: 'venue-review', ...over }) as Partial<Envelope>;

  it('merges elements per key, props per key, and "..." keeps the parent’s children', () => {
    const { envelope, issues } = mergeEnvelopes(
      [review()],
      child({
        body: [
          {
            format: 'json-render@0.24',
            spec: {
              elements: {
                rating: { props: { label: 'Stars' } },
                note: { type: 'StrText', props: { label: 'Note', mapTo: [] } },
                post: { children: ['...', 'note'] },
              },
            },
          },
        ],
      })
    );
    expect(issues).toEqual([]);
    const merged = envelope.body[0]?.spec.elements ?? {};
    expect(merged.rating?.props).toMatchObject({ label: 'Stars', required: true });
    expect(merged.post?.children).toEqual(['venue', 'rating', 'text', 'note']);
    expect(envelope.id).toBe('my-review');
    expect(envelope.extends).toBeUndefined();
  });

  it('removes with null, from children too, and replaces other arrays', () => {
    const { envelope } = mergeEnvelopes(
      [review()],
      child({
        rules: [{ id: 'lowRatingNeedsText', check: { '!!': { var: 'rating' } } }],
        body: [
          {
            format: 'json-render@0.24',
            spec: { elements: { venue: null, rating: { props: { mapTo: null } } } },
          },
        ],
      })
    );
    const merged = envelope.body[0]?.spec.elements ?? {};
    expect(merged.venue).toBeUndefined();
    expect(merged.post?.children).toEqual(['rating', 'text']);
    expect(merged.rating?.props?.mapTo).toBeUndefined();
    expect(envelope.rules).toEqual([
      expect.objectContaining({
        check: { '!!': { var: 'rating' } },
        message: 'Say why, for a low rating',
      }),
    ]);
  });

  it('reports a removed element that is still named', () => {
    const { issues } = mergeEnvelopes(
      [review()],
      child({ body: [{ format: 'json-render@0.24', spec: { elements: { rating: null } } }] })
    );
    expect(issues).toContainEqual({
      code: 'removed-in-use',
      path: '/rules/0/check',
      detail: 'rating',
    });
  });

  it('warns at a bare extends, not at a pinned one', () => {
    const pinned = `30078:${'a'.repeat(64)}:stufftr:venue-review`;
    const warnings = loadEnvelope(child({ extends: ['venue-review', pinned] })).issues.filter(
      (i) => i.code === 'bare-ref'
    );
    expect(warnings.map((i) => [i.severity, i.path, i.detail])).toEqual([
      ['warning', '/extends/0', 'venue-review'],
    ]);
  });

  it('warns at an "Add" naming its post type by bare id (#698)', () => {
    const pinned = `30078:${'a'.repeat(64)}:stufftr:venue-media`;
    const manifest = review();
    const els = elements(manifest);
    (els.post as { children: string[] }).children.push('add', 'add-pinned');
    const add = (ref: string) => ({
      type: 'StrButton',
      props: { label: 'Add' },
      children: [],
      on: {
        press: { action: 'composeLinked', params: { manifest: ref, links: [{ from: 'page' }] } },
      },
    });
    els.add = add('venue-media');
    els['add-pinned'] = add(pinned);
    const warnings = loadEnvelope(manifest).issues.filter((i) => i.code === 'bare-ref');
    expect(warnings.map((i) => [i.severity, i.path, i.detail])).toEqual([
      ['warning', '/body/0/spec/elements/add/on/press/params/manifest', 'venue-media'],
    ]);
  });

  it('loads a child with its resolved parents', async () => {
    const parents: Record<string, unknown> = { 'venue-review': review() };
    const written = child({
      body: [
        {
          format: 'json-render@0.24',
          spec: { elements: { rating: { props: { label: 'Stars' } } } },
        },
      ],
    });
    const loaded = await resolveEnvelope(
      written,
      async (ref) => parents[ref] as Envelope | undefined
    );
    expect(serious(loaded.issues)).toEqual([]);
    expect(loaded.post?.id).toBe('my-review');
    expect(loaded.fields[1]?.metadata?.label).toBe('Stars');
  });

  it('stops at a cycle and reports a missing parent', async () => {
    const a = { ...child({}), id: 'a', extends: 'b' };
    const b = { ...review(), id: 'b', extends: 'a' };
    const found: Record<string, unknown> = { a, b };
    const cycle = await resolveEnvelope(
      a,
      async (ref) => found[ref] as Envelope,
      {},
      new Set(['a'])
    );
    expect(cycle.issues).toContainEqual(
      expect.objectContaining({ severity: 'fatal', code: 'extends-cycle' })
    );
    const missing = await resolveEnvelope(child({}), async () => undefined);
    expect(codes(missing.issues)).toContain('parent-missing /extends');
  });

  /** `levels` of two parents each, which share theirs: `a1` and `b1` extend `a2` and `b2`, … */
  const lattice = (levels: number) => async (ref: string) => {
    const next = Number(ref.slice(1)) + 1;
    const above = next > levels ? {} : { extends: [`a${next}`, `b${next}`] };
    return { ...review(), id: ref, ...above } as Envelope;
  };

  it('asks once for a parent that several share (#787)', async () => {
    const asked = vi.fn(lattice(8));
    const loaded = await resolveEnvelope({ ...child({}), extends: ['a1', 'b1'] }, asked);
    expect(loaded.post?.id).toBe('my-review');
    expect(asked).toHaveBeenCalledTimes(16);
  });

  it('stops at too many levels or parents (#787)', async () => {
    const deep = vi.fn(lattice(1000));
    const first = await resolveEnvelope({ ...child({}), extends: 'a1' }, deep);
    expect(first.issues).toEqual([
      { severity: 'fatal', code: 'extends-too-deep', path: '/extends', detail: '10' },
    ]);
    expect(deep).toHaveBeenCalledTimes(10);
    const wide = vi.fn(async (ref: string) => ({ ...review(), id: ref }) as Envelope);
    const refs = Array.from({ length: 40 }, (_, i) => `p${i}`);
    const second = await resolveEnvelope({ ...child({}), extends: refs }, wide);
    expect(codes(second.issues)).toEqual(['extends-too-many /extends']);
    expect(wide).toHaveBeenCalledTimes(32);
  });

  it("reports a parent's own missing parent (#748)", async () => {
    const parent = { ...review(), id: 'b', extends: 'gone' };
    const loaded = await resolveEnvelope({ ...child({}), extends: 'b' }, async (ref) =>
      ref === 'b' ? (parent as Envelope) : undefined
    );
    expect(loaded.issues).toContainEqual(
      expect.objectContaining({ code: 'parent-missing', detail: 'gone' })
    );
  });
});

describe('a manifest nesting too deep (#705)', () => {
  it('is refused before its rules and schemas are walked', () => {
    let deep: unknown = { op: 'eq', args: [] };
    for (let i = 0; i < 50_000; i++) deep = { not: deep };
    const loaded = loadEnvelope({
      id: 'deep',
      version: '1.0.0',
      rules: [{ id: 'r', check: deep }],
      body: [
        {
          format: 'json-render@0.24',
          spec: { root: 'p', elements: { p: { type: 'StrPost', props: {}, children: [] } } },
        },
      ],
    });
    expect(loaded.issues).toEqual([
      { severity: 'fatal', code: 'too-deep', path: '', detail: '64' },
    ]);
  });
});

describe('relays a manifest names (#705)', () => {
  it('reports each one that won’t be asked', () => {
    const loaded = loadEnvelope({
      id: 'feed',
      version: '1.0.0',
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            root: 'page',
            elements: {
              page: {
                type: 'StrFeed',
                props: { relays: ['wss://nos.lol', 'ws://127.0.0.1:7777'] },
                children: [],
              },
            },
          },
        },
      ],
    });
    expect(loaded.issues.filter((i) => i.code === 'relay-not-used')).toEqual([
      {
        severity: 'presentation',
        code: 'relay-not-used',
        path: '/body/0/spec/elements/page/props/relays/1',
        detail: 'ws://127.0.0.1:7777',
      },
    ]);
  });
});

describe('`app` (#1011)', () => {
  const manifest = {
    id: 'club',
    version: '1.0.0',
    body: [
      {
        format: 'json-render@0.24',
        spec: { root: 'page', elements: { page: { type: 'StrFeed', props: {}, children: [] } } },
      },
    ],
  };

  it('is accepted whatever is in it, and changes nothing', () => {
    const loaded = loadEnvelope({ ...manifest, app: { icon: 'x', later: { any: [1] } } });
    expect(loaded.issues).toEqual([]);
    expect(loaded.body).toEqual(loadEnvelope(manifest).body);
  });

  it('is an object', () => {
    expect(loadEnvelope({ ...manifest, app: 'club' }).issues[0]?.severity).toBe('fatal');
  });
});
