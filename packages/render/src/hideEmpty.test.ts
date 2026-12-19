// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { hidesEmptyField, hidesField, isEmptyValue } from './hideEmpty';
import './web/fieldFrame';
import type { StrFieldFrame } from './web/fieldFrame';
import './web/postElement';
import type { StrPostForm } from './web/postElement';

describe('empty fields in view mode (hideEmpty, Q13 on #698)', () => {
  it('are none, an empty text or an empty list', () => {
    expect([undefined, null, '', []].every(isEmptyValue)).toBe(true);
    expect([0, false, 'x', ['x'], {}].some(isEmptyValue)).toBe(false);
  });

  it('are left out in view mode unless a post around them turns it off', () => {
    expect(hidesEmptyField('view', '', [undefined])).toBe(true);
    expect(hidesEmptyField('view', '', [true, false])).toBe(false);
    expect(hidesEmptyField('view', 'x', [true])).toBe(false);
    expect(hidesEmptyField('compose', '', [true])).toBe(false);
  });

  it('hides the frame of an empty field, and shows it once the post sets hideEmpty false', async () => {
    const post = document.createElement('str-post-form') as StrPostForm;
    post.mode = 'view';
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.mode = 'view';
    frame.field = { id: 'genres', type: 'string', uiPlugin: 'text', mapTo: [] };
    frame.value = [];
    post.append(frame);
    document.body.append(post);
    await frame.updateComplete;
    expect(frame.hasAttribute('omitted')).toBe(true);
    post.hideEmpty = false;
    await post.updateComplete;
    await frame.updateComplete;
    expect(frame.hasAttribute('omitted')).toBe(false);
    frame.value = 'punk';
    post.hideEmpty = true;
    await post.updateComplete;
    await frame.updateComplete;
    expect(frame.hasAttribute('omitted')).toBe(false);
  });

  it('leaves out the fields a post around them names in hideFields, in view mode only', async () => {
    expect(hidesField('view', 'geo', [undefined, ['geo']])).toBe(true);
    expect(hidesField('compose', 'geo', [['geo']])).toBe(false);
    const post = document.createElement('str-post-form') as StrPostForm;
    post.mode = 'view';
    post.hideFields = ['geo'];
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.mode = 'view';
    frame.field = { id: 'geo', type: 'string', uiPlugin: 'text', mapTo: [] };
    frame.value = 'u2edk';
    post.append(frame);
    document.body.append(post);
    await frame.updateComplete;
    expect(frame.hasAttribute('omitted')).toBe(true);
    post.hideFields = [];
    await post.updateComplete;
    await frame.updateComplete;
    expect(frame.hasAttribute('omitted')).toBe(false);
  });
});
