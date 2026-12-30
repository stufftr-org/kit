// @vitest-environment happy-dom
import type { StrSearchBox } from '@stufftr/ui/web/search-box';
import { afterEach, expect, it, vi } from 'vitest';
import { shareIntoPage } from '../browser/shares';
import { clearShareActions, registerShareAction } from '../shareActions';
import './shareChooserElement';

afterEach(() => {
  clearShareActions();
  document.body.replaceChildren();
});

const chooser = async () => {
  const element = document.createElement('str-share-chooser');
  document.body.append(element);
  await element.updateComplete;
  return element;
};

it('has one search for the actions with one, and runs the one it was found by (#1005)', async () => {
  const [chat, own, note] = [vi.fn(), vi.fn(), vi.fn()];
  const search = async () => [];
  registerShareAction({ id: 'chat', label: 'Chat', search: { label: 'Chats', search }, run: chat });
  registerShareAction({ id: 'own', label: 'Own', search: { label: 'Types', search }, run: own });
  registerShareAction({ id: 'note', label: 'Write a post', run: note });
  const element = await chooser();
  const shared = { text: 'hello', files: [] };
  shareIntoPage(shared);
  await element.updateComplete;
  const box = element.shadowRoot?.querySelector<StrSearchBox>('str-search-box');
  expect(box?.searches.map(({ id }) => id).sort()).toEqual(['chat', 'own']);
  expect(element.shadowRoot?.querySelectorAll('.str-list-item')).toHaveLength(1);

  const result = { id: '30078:a:gig', label: 'Gig' };
  box?.dispatchEvent(new CustomEvent('str-search-pick', { detail: { search: 'own', result } }));
  expect(own).toHaveBeenCalledWith(shared, result);
  expect(chat).not.toHaveBeenCalled();
  expect(note).not.toHaveBeenCalled();
});

it('asks also when the only action has a search', async () => {
  const run = vi.fn();
  const search = { label: 'Chats', search: async () => [] };
  registerShareAction({ id: 'chat', label: 'Chat', search, run });
  const element = await chooser();
  shareIntoPage({ text: 'hello', files: [] });
  await element.updateComplete;
  expect(run).not.toHaveBeenCalled();
  expect(element.shadowRoot?.querySelector('str-search-box')).toBeTruthy();
});
