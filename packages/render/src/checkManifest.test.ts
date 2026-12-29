import { STANDARD_KIND1_POST_ENVELOPE } from '@stufftr/manifest/standardPost';
import { describe, expect, it } from 'vitest';
import { checkManifest } from './checkManifest';

const child = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'my-note-v1',
  version: '1.0.0',
  metadata: { name: 'My note' },
  extends: STANDARD_KIND1_POST_ENVELOPE.id,
};

describe('checkManifest: the parents `extends` names (#911)', () => {
  it('finds a registered one by itself', async () => {
    const { issues, post } = await checkManifest(child);
    expect(issues.map((issue) => issue.code)).not.toContain('parent-missing');
    expect(issues.filter((issue) => issue.severity === 'fatal')).toEqual([]);
    expect(post?.fields.map((field) => field.id)).toContain('content');
  });

  it('asks only `resolve` when it is given', async () => {
    const { issues } = await checkManifest(child, { resolve: async () => undefined });
    expect(issues.map((issue) => issue.code)).toContain('parent-missing');
  });
});
