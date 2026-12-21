import type { Spec } from '@json-render/core';
import { describe, expect, it } from 'vitest';
import { hiddenRequiredIssues } from './hiddenChecks';

const spec = (postProps: Record<string, unknown>, venue: Record<string, unknown>): Spec =>
  ({
    root: 'post',
    elements: {
      post: { type: 'StrPost', props: postProps, children: ['venue', 'text'] },
      venue: { type: 'StrVenue', props: { label: 'Venue', ...venue }, children: [] },
      text: { type: 'StrText', props: { label: 'Text' }, children: [] },
    },
  }) as unknown as Spec;

describe('hiddenRequiredIssues (Q22 on #698)', () => {
  it('warns about a required field a StrPost hides with no value', () => {
    const issues = hiddenRequiredIssues(
      spec({ hideFields: ['venue'] }, { required: true }),
      '/body/0/spec'
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      severity: 'warning',
      code: 'hidden-required',
      path: '/body/0/spec/elements/post/props/hideFields',
    });
  });

  it('is quiet when the field has a default or a value, or is optional', () => {
    expect(
      hiddenRequiredIssues(
        spec(
          { hideFields: ['venue'] },
          { required: true, schema: { type: 'string', default: 'x' } }
        ),
        ''
      )
    ).toEqual([]);
    expect(
      hiddenRequiredIssues(
        spec({ hideFields: ['venue'], values: { venue: 'x' } }, { required: true }),
        ''
      )
    ).toEqual([]);
    expect(hiddenRequiredIssues(spec({ hideFields: ['venue'] }, {}), '')).toEqual([]);
  });

  it('finds a hidden required field placed in a slot', () => {
    const slotted = {
      root: 'post',
      elements: {
        post: { type: 'StrPost', props: { hideFields: ['venue'] }, children: ['split'] },
        split: { type: 'StrSplit', props: {}, slots: { start: ['text'], end: ['venue'] } },
        venue: { type: 'StrVenue', props: { required: true } },
        text: { type: 'StrText', props: {} },
      },
    } as unknown as Spec;
    expect(hiddenRequiredIssues(slotted, '')).toMatchObject([
      { code: 'hidden-required', path: '/elements/post/props/hideFields' },
    ]);
  });
});
