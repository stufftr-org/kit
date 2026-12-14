import type { PostField } from '@stufftr/plugins/types';
import { nip19 } from 'nostr-tools';
import { describe, expect, it } from 'vitest';
import { referenceList, referencePlugin, referencesFromText, referenceTag, urlToAdd } from './core';

const pk = 'a'.repeat(64);
const id = 'b'.repeat(64);
const npub = nip19.npubEncode(pk);
const note = nip19.noteEncode(id);
const naddr = nip19.naddrEncode({ kind: 30818, pubkey: pk, identifier: 'pivovar-z' });

const field: PostField = {
  id: 'references',
  type: 'string[]',
  uiPlugin: 'reference',
  attachTo: 'content',
  mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
};

describe('reference values (#651)', () => {
  it('are lists, and a value from before list types reads as one', () => {
    expect(referenceList(['https://a.example/'])).toEqual(['https://a.example/']);
    expect(referenceList('https://a.example/')).toEqual(['https://a.example/']);
    expect(referenceList(undefined)).toEqual([]);
    const old = JSON.stringify({
      urls: ['https://a.example/'],
      p: [pk],
      q: [id],
      a: [`30818:${pk}:pivovar-z`],
    });
    expect(referenceList(old)).toEqual([
      'https://a.example/',
      `nostr:${npub}`,
      `nostr:${note}`,
      `nostr:${naddr}`,
    ]);
    expect(referenceList('{broken')).toEqual([]);
  });

  it('give an r, p, q or a tag per item', () => {
    expect(referenceTag('https://a.example/')).toEqual(['r', 'https://a.example/']);
    expect(referenceTag(`nostr:${npub}`)).toEqual(['p', pk]);
    expect(referenceTag(`nostr:${note}`)).toEqual(['q', id]);
    expect(referenceTag(`nostr:${naddr}`)).toEqual(['a', `30818:${pk}:pivovar-z`]);
    expect(referenceTag('nostr:npub1broken')).toBeUndefined();
    expect(referenceTag('javascript:alert(1)')).toBeUndefined();
    expect(
      referencePlugin.extraTags?.(['https://a.example/', `nostr:${npub}`, 'junk'], field)
    ).toEqual([
      ['r', 'https://a.example/'],
      ['p', pk],
    ]);
  });

  it('are found in the attached text, without repeating what the value has', () => {
    const text = `See https://a.example/?utm_source=x and nostr:${npub}, also ${note}.`;
    const first = referencesFromText({ content: text }, field, 'content');
    expect(first).toEqual({
      references: ['https://a.example/', `nostr:${npub}`, `nostr:${note}`],
    });
    // The same pubkey as an nprofile, and the same URL: nothing new
    const nprofile = nip19.nprofileEncode({ pubkey: pk });
    const again = `${text} nostr:${nprofile} https://a.example/`;
    expect(referencesFromText({ content: again, ...first }, field, 'content')).toEqual({});
    // An old JSON value grows into a list
    const old = JSON.stringify({ urls: ['https://b.example/'], p: [], q: [], a: [] });
    expect(
      referencesFromText({ content: 'https://c.example', references: old }, field, 'content')
    ).toEqual({ references: ['https://b.example/', 'https://c.example/'] });
  });

  it('take a typed URL once, and only http(s)', () => {
    expect(urlToAdd(' https://a.example ', [])).toBe('https://a.example/');
    expect(urlToAdd('https://a.example', ['https://a.example/'])).toBeUndefined();
    expect(urlToAdd('ftp://a.example', [])).toBeUndefined();
  });
});
