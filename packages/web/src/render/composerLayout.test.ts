// @vitest-environment happy-dom
import type { StrSegmented } from '@stufftr/ui/web/segmented';
import { afterEach, describe, expect, it } from 'vitest';
import '../components';
import '@stufftr/render/renderComponents';
import { layoutOf } from './composerLayout';
import { editorLayout } from './composerPanels';
import './dashboardComposer';
import type { StrDashboardComposer } from './dashboardComposer';
import type { StrSpecEditor } from './specEditor';

afterEach(() => document.body.replaceChildren());

describe('panels by width (UI finding 6 on #691)', () => {
  it('is a phone below 40rem, a notebook below 64rem, else wide', () => {
    expect([30, 40, 63, 64, 90].map(layoutOf)).toEqual([
      'phone',
      'notebook',
      'notebook',
      'wide',
      'wide',
    ]);
  });

  it('stands the editor side by side when wide, stacked on a notebook, one panel on a phone', () => {
    expect(editorLayout('wide', 'tree')).toBe('columns');
    expect(editorLayout('notebook', 'preview')).toBe('stacked');
    expect(editorLayout('phone', 'tree')).toBe('tree');
    expect(editorLayout('phone', 'element')).toBe('element');
  });

  it('shows a phone one panel at a time, and the element once one is picked', async () => {
    const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
    document.body.append(el);
    await el.updateComplete;
    await el.checked;
    el._layout = 'phone';
    await el.updateComplete;
    const root = el.shadowRoot as ShadowRoot;
    const tabs = root.querySelector('.composer > str-segmented') as StrSegmented;
    expect(tabs.options.map((o) => o.label)).toEqual(['Tree', 'Element', 'Preview']);
    const editor = root.querySelector('str-spec-editor') as StrSpecEditor;
    expect(editor.layout).toBe('tree');
    expect(root.querySelector('str-dashboard')).toBeNull();
    editor.dispatchEvent(
      new CustomEvent('str-select', { detail: { selected: 'feed' }, bubbles: true, composed: true })
    );
    await el.updateComplete;
    expect(editor.layout).toBe('element');
    el._tab = 'preview';
    await el.updateComplete;
    expect(root.querySelector('str-spec-editor')).toBeNull();
    expect(root.querySelector('str-dashboard')).not.toBeNull();
    expect(root.querySelector('str-split')).toBeNull();
  });

  it('puts editor and preview in a split otherwise', async () => {
    const el = document.createElement('str-dashboard-composer') as StrDashboardComposer;
    document.body.append(el);
    await el.updateComplete;
    await el.checked;
    await el.updateComplete;
    const root = el.shadowRoot as ShadowRoot;
    expect(root.querySelector('str-split str-spec-editor')?.getAttribute('layout')).toBe('columns');
    expect(root.querySelector('str-split str-dashboard')).not.toBeNull();
  });
});
