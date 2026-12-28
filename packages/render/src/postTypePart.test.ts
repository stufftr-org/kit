import type { Envelope } from '@stufftr/manifest/envelope';
import { registerManifestAt } from '@stufftr/manifest/lookup';
import { describe, expect, it } from 'vitest';
import { loadManifestAt } from './byAddress';
import { checkManifest } from './checkManifest';
import './renderComponents';
import {
  inlineParts,
  inlinePostTypes,
  partAsManifest,
  postTypePart,
  withPartPublished,
} from '@stufftr/manifest/postTypePart';

const address = `30078:${'b'.repeat(64)}:stufftr:prague-gigs`;
const dashboard = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'prague-gigs',
  version: '1.0.0',
  metadata: { name: 'Prague gigs' },
  fields: [
    { id: 'venue', type: 'text' },
    { id: 'other', type: 'text' },
  ],
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrTabs', props: {}, children: ['addGig', 'list'] },
          addGig: { type: 'StrPost', props: { kind: 1, title: 'Add a gig' }, children: ['venue'] },
          venue: { type: 'StrText', props: { label: 'Venue' }, children: [] },
          list: { type: 'StrFeed', props: {}, children: [] },
        },
      },
    },
  ],
} as unknown as Envelope;

describe('a post type placed inline in a dashboard (#701, Q36)', () => {
  it('is the StrPost element and its subtree, with the fields it takes', () => {
    const found = postTypePart(dashboard, 'addGig');
    expect(found.success).toBe(true);
    if (!found.success) return;
    expect(found.data.id).toBe('prague-gigs#addGig');
    expect(found.data.metadata?.name).toBe('Add a gig');
    expect(found.data.fields?.map((f) => f.id)).toEqual(['venue']);
    const spec = found.data.body[0]?.spec as unknown as { root: string; elements: object };
    expect(spec.root).toBe('addGig');
    expect(Object.keys(spec.elements)).toEqual(['addGig', 'venue']);
  });

  it('takes the fields placed in slots too, and moves them all when published (#705 review)', () => {
    const slotted = structuredClone(dashboard) as unknown as {
      body: { spec: { elements: Record<string, object> } }[];
    };
    const elements = slotted.body[0]?.spec.elements ?? {};
    elements.addGig = { type: 'StrPost', props: {}, children: ['split'] };
    elements.split = {
      type: 'StrSplit',
      props: {},
      children: [],
      slots: { start: ['venue'], end: ['other'] },
    };
    elements.other = { type: 'StrText', props: { label: 'Other' }, children: [] };
    const found = postTypePart(slotted as unknown as Envelope, 'addGig');
    if (!found.success) throw new Error(found.error);
    expect(found.data.fields?.map((f) => f.id)).toEqual(['venue', 'other']);
    const published = withPartPublished(slotted as unknown as Envelope, 'addGig', address);
    const left =
      (published.body[0]?.spec as unknown as { elements: object } | undefined)?.elements ?? {};
    expect(Object.keys(left).sort()).toEqual(['addGig', 'list', 'page']);
  });

  it('gives all of a page’s, by element id (#799)', () => {
    const parts = inlineParts(dashboard);
    expect(Object.keys(parts)).toEqual(['addGig']);
    expect(parts.addGig?.metadata?.name).toBe('Add a gig');
  });

  it('is an issue when the element is missing or not a StrPost', () => {
    expect(postTypePart(dashboard, 'nope')).toEqual({ success: false, error: 'not-found' });
    expect(postTypePart(dashboard, 'list')).toEqual({ success: false, error: 'not-a-post' });
  });

  it('loads by `<address>#<element id>`', async () => {
    const remove = registerManifestAt(address, dashboard);
    const loaded = await loadManifestAt(`${address}#addGig`);
    expect((loaded.spec as unknown as { root: string } | undefined)?.root).toBe('addGig');
    const wrong = await loadManifestAt(`${address}#list`);
    expect(wrong.issues.map((i) => i.code)).toEqual(['part-not-a-post']);
    remove();
  });
});

describe('publishing an inline post type as its own manifest (#701)', () => {
  it('lists the inline post types, makes one a manifest and points the dashboard to it', () => {
    expect(inlinePostTypes(dashboard)).toEqual([{ id: 'addGig', title: 'Add a gig' }]);
    const own = partAsManifest(dashboard, 'addGig');
    expect(own.success && own.data.id).toBe('prague-gigs-addGig');
    const at = `30078:${'b'.repeat(64)}:stufftr:prague-gigs-addGig`;
    const after = withPartPublished(dashboard, 'addGig', at);
    const spec = after.body[0]?.spec as unknown as { elements: Record<string, unknown> };
    expect(Object.keys(spec.elements)).toEqual(['page', 'addGig', 'list']);
    expect(spec.elements.addGig).toMatchObject({ props: { postType: at }, children: [] });
    expect(after.fields?.map((f) => f.id)).toEqual(['other']);
    expect(inlinePostTypes(after)).toEqual([]);
  });

  it('doesn’t offer a plain post type’s own root StrPost (#691)', () => {
    const plain = {
      $schema: 'stufftr:manifest@0.1.0',
      id: 'post',
      version: '1.0.0',
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            root: 'post',
            elements: {
              post: { type: 'StrPost', props: {}, children: ['text'] },
              text: { type: 'StrTextarea', props: { label: 'Text' }, children: [] },
            },
          },
        },
      ],
    } as never;
    expect(inlinePostTypes(plain)).toEqual([]);
  });

  it('names itself with title, which StrPost’s contract takes (#691)', async () => {
    const checked = await checkManifest(dashboard);
    const title = checked.issues.filter((issue) => issue.path.includes('addGig'));
    expect(title.filter((issue) => `${issue.detail}`.includes('title'))).toEqual([]);
  });
});
