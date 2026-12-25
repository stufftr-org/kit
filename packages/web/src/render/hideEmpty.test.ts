// @vitest-environment happy-dom

import { hidesField } from '@stufftr/render/hideEmpty';
import { describe, expect, it } from 'vitest';
import './fieldFrame';
import type { StrFieldFrame } from './fieldFrame';
import './postElement';
import type { StrPost } from './postElement';
// Loaded up front: StrPost loads it lazily, which could finish after the test ended
import './renderElement';

describe('empty fields in view mode, at the field frames (hideEmpty, Q13 on #698)', () => {
  it('hides the frame of an empty field, and shows it once the post sets hideEmpty false', async () => {
    const post = document.createElement('str-post') as StrPost;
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

  it('shows a web address on its own as a link (#705)', async () => {
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.mode = 'view';
    frame.field = { id: 'link', type: 'string', uiPlugin: 'text', mapTo: [] };
    frame.value = 'https://tickets.example/gig';
    document.body.append(frame);
    await frame.updateComplete;
    const link = () => frame.shadowRoot?.querySelector('a');
    expect(link()?.getAttribute('href')).toBe('https://tickets.example/gig');
    expect(link()?.rel).toContain('noopener');
    for (const value of ['javascript:alert(1)', 'see https://tickets.example']) {
      frame.value = value;
      await frame.updateComplete;
      expect(link()).toBeNull();
    }
    frame.remove();
  });

  it('leaves out the fields a post around them names in hideFields, in every mode', async () => {
    expect(hidesField('view', 'geo', [undefined, ['geo']])).toBe(true);
    // In every mode (Q22 on #698): its input isn't drawn either
    expect(hidesField('compose', 'geo', [['geo']])).toBe(true);
    expect(hidesField('edit', 'geo', [['other']])).toBe(false);
    const post = document.createElement('str-post') as StrPost;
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

  it('shows a field a post around it fixes (readonlyFields) as its value, not an input (Q19)', async () => {
    const post = document.createElement('str-post') as StrPost;
    post.mode = 'compose';
    post.readonlyFields = ['title'];
    const frame = document.createElement('str-field-frame') as StrFieldFrame;
    frame.mode = 'compose';
    frame.field = { id: 'title', type: 'string', uiPlugin: '', mapTo: [] };
    frame.value = 'Fixed';
    post.append(frame);
    document.body.append(post);
    await frame.updateComplete;
    expect(frame.shadowRoot?.querySelector('input')).toBeNull();
    expect(frame.shadowRoot?.querySelector('.value')?.textContent).toBe('Fixed');
    post.readonlyFields = [];
    frame.requestUpdate();
    await frame.updateComplete;
    expect(frame.shadowRoot?.querySelector('input')).not.toBeNull();
    post.remove();
  });
});
