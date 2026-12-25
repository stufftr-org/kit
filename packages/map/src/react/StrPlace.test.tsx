// @vitest-environment happy-dom
import { registerComponent } from '@stufftr/plugins/components';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { StrPlace } from '../react';

vi.mock('@stufftr/signer', () => ({ fetchEvents: vi.fn(async () => []) }));

class Detail extends HTMLElement {
  connectedCallback() {
    queueMicrotask(() =>
      this.dispatchEvent(new CustomEvent('str-place-detail-ready', { detail: { drawn: true } }))
    );
  }
}
customElements.define('test-place-page', Detail);
afterEach(() => document.body.replaceChildren());

it("shows a place's whole page instead of its facts (#681)", async () => {
  registerComponent({ id: 'str-place-detail', tagName: 'test-place-page', input: {} });
  const box = document.body.appendChild(document.createElement('div'));
  const root = createRoot(box);
  const item = { id: 'osm:node:1', name: 'Bar', lat: 1, lon: 2, hours: 'Mo-Fr' };
  root.render(createElement(StrPlace, { item, placeType: 'place-v1', onReview: () => {} }));
  await vi.waitFor(() => expect(box.querySelector('test-place-page')).toBeTruthy());
  await vi.waitFor(() => expect(box.textContent).not.toContain('Mo-Fr'));
  expect(box.textContent).not.toContain('Add a review');
  expect(box.textContent).toContain('OpenStreetMap');
  root.unmount();
});
