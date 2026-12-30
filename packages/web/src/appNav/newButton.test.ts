// @vitest-environment happy-dom
import { MANIFEST_SEARCH } from '@stufftr/plugins/menu';
import { render } from 'lit';
import { expect, it, vi } from 'vitest';
import { newButton } from './newButton';

it('starts empty again after a manifest was saved from JSON, so a newer one can be pasted', () => {
  const saved = vi.fn();
  const search = { id: MANIFEST_SEARCH, label: 'Manifests', search: async () => [] };
  const openJson = { label: 'From JSON or a file', saved };
  render(newButton('New', [{ search, pick: vi.fn(), openJson }]), document.body);
  const post = document.querySelector('str-post');
  if (!post) throw new Error('no composer');
  Object.assign(post, { value: 'what was pasted' });
  const detail = { address: '30078:me:stufftr:page' };
  post.dispatchEvent(new CustomEvent('str-manifest-draft', { detail, bubbles: true }));
  expect(saved).toHaveBeenCalledWith(detail.address);
  const next = document.querySelector('str-post');
  expect(next).not.toBe(post);
  expect(next?.hasAttribute('starts-as-json')).toBe(true);
  expect(next).not.toHaveProperty('value');
});
