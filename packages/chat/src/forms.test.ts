import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import {
  answerText,
  askedForm,
  asksForFiles,
  filledIn,
  formAnswer,
  formOf,
  formProblems,
  formQuestion,
  startValues,
} from './forms';
import { repliedTo, typedContent } from './messages';

const ADDRESS = `30078:${'a'.repeat(64)}:stufftr:are-you-coming`;
const WORDS = { yes: 'Yes', no: 'No' };

const COMING = {
  id: 'answer',
  type: 'enum',
  uiPlugin: 'select',
  required: true,
  input: {
    options: [
      { value: 'yes', label: 'Yes, sure' },
      { value: 'no', label: 'No' },
    ],
  },
  metadata: { label: 'Coming' },
};
const GUESTS = {
  id: 'guests',
  type: 'number',
  uiPlugin: 'number',
  input: { value: { schema: { type: 'number', minimum: 1, default: 1 } } },
  metadata: { label: 'Guests' },
};
const manifest = (...fields: object[]) =>
  ({ id: 'are-you-coming', version: '1.0.0', fields }) as unknown as NostrPostManifest;

describe('formQuestion', () => {
  it('is a text for other apps, and names its form', () => {
    const draft = formQuestion(' Are you coming? ', ADDRESS);
    expect(draft.content).toBe('Are you coming?');
    expect(askedForm({ tags: draft.tags ?? [] })).toBe(ADDRESS);
  });

  it('is no form without an address, or as another type', () => {
    expect(
      askedForm({
        tags: [
          ['stufftr-type', 'stufftr/ask'],
          ['stufftr-data', 'null'],
        ],
      })
    ).toBeUndefined();
    const { tags = [] } = formAnswer({ id: 'q', pubkey: 'p' }, ADDRESS, {}, '');
    expect(askedForm({ tags })).toBeUndefined();
  });
});

describe('formAnswer', () => {
  it('answers the question with the values and their text', () => {
    const { content, tags = [] } = formAnswer(
      { id: 'q1', pubkey: 'ana' },
      ADDRESS,
      { answer: 'yes' },
      'Are you coming?: Yes'
    );
    expect(content).toBe('Are you coming?: Yes');
    expect(repliedTo({ kind: 14, tags })).toBe('q1');
    expect(typedContent({ tags })).toEqual({
      type: 'stufftr/answer',
      data: { answer: 'yes' },
      manifest: ADDRESS,
    });
  });
});

describe('answerText', () => {
  it('puts one answer after the question, by its label', () => {
    expect(answerText('Coming?', manifest(COMING), { answer: 'yes' }, WORDS)).toBe(
      'Coming?: Yes, sure'
    );
  });

  it('has a line per answer when the form has several fields, and none for empty ones', () => {
    const form = manifest(COMING, GUESTS, { id: 'car', type: 'boolean', uiPlugin: 'checkbox' });
    expect(answerText('Coming?', form, { answer: 'no', guests: '', car: false }, WORDS)).toBe(
      'Coming?\nComing: No\ncar: No'
    );
  });
});

describe('formProblems', () => {
  const form = formOf(manifest(COMING, GUESTS));

  it('asks for what is required, wherever a post would write it', () => {
    expect(formProblems(form, startValues(form))).toHaveLength(1);
    expect(formProblems(form, { answer: 'yes' })).toEqual([]);
  });

  it('checks the values', () => {
    expect(formProblems(form, { answer: 'yes', guests: 0 })).toHaveLength(1);
  });
});

it('starts with the defaults, and leaves out what was cleared', () => {
  const form = manifest(COMING, GUESTS);
  expect(startValues(form)).toEqual({ guests: 1 });
  expect(filledIn(form, { answer: 'yes', guests: '' })).toEqual({ answer: 'yes' });
});

it('finds a file field, also in a group', () => {
  const photo = { id: 'photo', type: 'string', uiPlugin: 'media' };
  expect(asksForFiles(manifest(COMING))).toBe(false);
  expect(
    asksForFiles(
      manifest({ id: 'g', type: 'object', uiPlugin: 'group', input: { fields: [photo] } })
    )
  ).toBe(true);
});
