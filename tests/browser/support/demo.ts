/**
 * Steps on the dashboard demo (`/examples/dashboard-demo/`), as #729's how-to describes them
 */
import { expect, type Locator, type Page } from '@playwright/test';

export const DEMO = '/examples/dashboard-demo/';

/** #729's test page: two private values, one kept on the device, a feed naming two relays */
export const KEEPING_PAGE = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'test-keeping',
  version: '0.1.0',
  metadata: { name: 'Test keeping' },
  persist: { '/topics': 'private', '/mood': 'private', '/note': 'device' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        state: { topics: [], mood: '', note: '' },
        elements: {
          page: {
            type: 'StrSection',
            props: { label: 'Test keeping' },
            children: ['topics', 'mood', 'note', 'feed'],
          },
          topics: {
            type: 'StrCombo',
            props: {
              label: 'Topics',
              options: ['bitcoin', 'photography', 'music'],
              value: { $bindState: '/topics' },
            },
          },
          mood: {
            type: 'StrCombo',
            props: {
              label: 'Mood',
              single: true,
              options: ['Good', 'Tired'],
              value: { $bindState: '/mood' },
            },
          },
          note: {
            type: 'StrCombo',
            props: {
              label: 'Only on this device',
              single: true,
              options: ['One', 'Two'],
              value: { $bindState: '/note' },
            },
          },
          feed: {
            type: 'StrFeed',
            props: {
              kinds: [1],
              limit: 2,
              relays: ['wss://relay.nostr.band', 'wss://offchain.pub'],
              tags: { t: { $state: '/topics' } },
            },
          },
        },
      },
    },
  ],
};

/**
 * KEEPING_PAGE with a feed that reads no private state: since #705's review the spec's relays of
 * an element that reads the reader's own state are neither read nor asked about
 */
export const RELAYS_PAGE = {
  ...KEEPING_PAGE,
  id: 'test-relays',
  body: KEEPING_PAGE.body.map((part) => ({
    ...part,
    spec: {
      ...part.spec,
      elements: {
        ...part.spec.elements,
        feed: {
          ...part.spec.elements.feed,
          props: { ...part.spec.elements.feed.props, tags: { t: ['bitcoin'] } },
        },
      },
    },
  })),
};

/** A menu item of an open ⋯ menu */
export const menuItem = (scope: Locator | Page, name: string | RegExp): Locator =>
  scope
    .getByRole('menuitem', { name })
    .or(scope.getByRole('menuitemradio', { name }))
    .or(scope.getByRole('menuitemcheckbox', { name }))
    .first();

/** Opens the ⋯ menu of a post (the first one in `scope`) */
export async function openMenu(scope: Locator): Promise<void> {
  const button = scope.getByRole('button', { name: 'More', exact: true }).first();
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

/** Opens the demo, with the pretend private space of #729's how-to unless `keeper` is false */
export async function openDemo(page: Page, { keeper = true } = {}): Promise<void> {
  await page.goto(DEMO);
  await expect(
    page.locator('#editor').getByRole('button', { name: 'More', exact: true })
  ).toBeVisible();
  if (!keeper) return;
  await page.evaluate(async () => {
    const kit = await import(`${location.origin}/stufftr.js`);
    const box: Record<string, unknown> = {};
    kit.registerKeeper('private', {
      read: async (key: string) => box[key],
      write: async (key: string, value: unknown) => {
        box[key] = value;
      },
    });
  });
}

/** Section 2: ⋯ → JSON, replace everything with the manifest; returns the preview */
export async function pasteManifest(page: Page, manifest: unknown): Promise<Locator> {
  const editor = page.locator('#editor');
  await openMenu(editor);
  await menuItem(editor, 'JSON').click();
  const box = editor.getByRole('textbox').first();
  await box.fill(JSON.stringify(manifest, null, 2));
  const preview = page.locator('#editor-preview');
  await preview.scrollIntoViewIfNeeded();
  return preview;
}

/** Picks options of a <str-combo> by its label */
export async function pick(scope: Locator, label: string, ...options: string[]): Promise<void> {
  const combo = scope.getByRole('combobox', { name: label }).first();
  await combo.click();
  for (const option of options) {
    await scope.page().getByRole('option', { name: option, exact: true }).first().click();
  }
  await scope.page().keyboard.press('Escape');
}
