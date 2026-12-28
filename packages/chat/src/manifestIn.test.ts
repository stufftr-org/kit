import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { expect, it } from 'vitest';
import { manifestIn } from './manifestIn';

const manifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'notes',
  body: [{ format: 'json-render@0.24', spec: { root: 'a', elements: { a: { type: 'StrFeed' } } } }],
};

it('finds a manifest sent as JSON, in an answer, in a link and by address', () => {
  expect(manifestIn(JSON.stringify(manifest))).toEqual({ manifest });
  expect(manifestIn(`Try this:\n\`\`\`json\n${JSON.stringify(manifest)}\n\`\`\``)).toEqual({
    manifest,
  });
  expect(manifestIn('look https://app.example/#chat=&manifest=abc_-1 nice')).toEqual({
    link: 'https://app.example/#chat=&manifest=abc_-1',
  });
  const of = (kind: number, identifier: string) =>
    encodeNaddr(`${kind}:${'a'.repeat(64)}:${identifier}`) ?? '';
  const page = of(30078, 'stufftr:notes');
  expect(manifestIn(`nostr:${page}`)).toEqual({ link: `#manifest=${page}` });
  expect(manifestIn(of(30023, 'an-article'))).toBeUndefined();
});

it('leaves every other text as it is', () => {
  for (const text of ['hello {body}', '{"body": "text"}', '{"body": [{}]}', 'https://a.example/#x'])
    expect(manifestIn(text)).toBeUndefined();
});
