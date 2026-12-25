// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { StrDashboard } from './StrDashboard';
import { StrPost } from './StrPost';
import { StrTabs } from './StrTabs';
// Loaded up front: the wrappers load it by id, and a load still running when the file ends
// would land after teardown.
import '@stufftr/web/render';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(node));
  return { host, root };
};

describe('React wrappers of the components (#698, Q14)', () => {
  it('StrPost sets its props as the element’s properties and maps its events', async () => {
    const onPublished = vi.fn();
    const values = { rating: 3 };
    const { host, root } = await mount(
      <StrPost
        mode="compose"
        postType="venue-review"
        values={values}
        className="x"
        onPublished={onPublished}
      />
    );
    // Loaded by its id, upgraded with the properties set before
    await act(async () => {
      await customElements.whenDefined('str-post');
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    const element = host.querySelector('str-post') as unknown as HTMLElement &
      Record<string, unknown>;
    expect(element.shadowRoot).not.toBeNull();
    expect(element.className).toBe('x');
    expect(element.mode).toBe('compose');
    expect(element.postType).toBe('venue-review');
    expect(element.values).toBe(values);
    element.dispatchEvent(new CustomEvent('str-post-published', { detail: { events: [] } }));
    expect(onPublished).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });

  it('gives a prop left out on a later render the element’s own value again (#705 review)', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<StrPost mode="compose" postType="30078:a:b" />));
    const element = host.querySelector('str-post') as unknown as Record<string, unknown>;
    expect(element.postType).toBe('30078:a:b');
    await act(async () => root.render(<StrPost mode="view" />));
    expect(element.postType).toBeUndefined();
    expect(element.mode).toBe('view');
    // Its class's default, not what was read before the element was defined (#705 review)
    await act(async () => root.render(<StrPost />));
    expect(element.mode).toBe('compose');
    await act(async () => root.unmount());
  });

  it('StrDashboard maps onStateChange to its state event', async () => {
    const onStateChange = vi.fn();
    const { host, root } = await mount(<StrDashboard onStateChange={onStateChange} />);
    host.querySelector('str-dashboard')?.dispatchEvent(new CustomEvent('str-state-change'));
    expect(onStateChange).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });

  it('a layout component keeps its children', async () => {
    const { host, root } = await mount(
      <StrTabs>
        <p>inside</p>
      </StrTabs>
    );
    expect(host.querySelector('str-tabs p')?.textContent).toBe('inside');
    await act(async () => {
      await customElements.whenDefined('str-tabs');
    });
    await act(async () => root.unmount());
  });
});
