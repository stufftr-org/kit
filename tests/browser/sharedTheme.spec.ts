/** A theme published for others, offered by a page and added to an app's themes (#714) */
import { expect, test } from './support/fixtures';

test('A published theme, offered by its address and added to the app’s themes (#714)', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  await page.goto('/examples/dashboard-demo/');
  await page.evaluate(async () => {
    const { publishTheme } = (await import(new URL('/stufftr.js', location.href).href)) as {
      publishTheme: (theme: object, as: object) => Promise<string>;
    };
    const theme = {
      scheme: 'light',
      seeds: { primary: '#c1121f', surface: '#f4efe4' },
      font: 'Courier New, monospace',
      roundness: 0,
    };
    const src = await publishTheme(theme, { d: 'zine', title: 'Zine' });
    const add = (set: object) => {
      const editor = document.createElement('str-theme-editor');
      document.body.prepend(Object.assign(editor, set));
    };
    const dark = { label: 'Night', theme: { scheme: 'dark', seeds: { primary: '#ff8800' } } };
    add({ id: 'offered', embedded: true, presets: [{ src }, dark] });
    add({ id: 'app', mode: 'compact', looks: [] });
  });
  const event = relay.events().find((e) => e.kind === 36767);
  expect(event?.tags).toContainEqual(['c', '#c1121f', 'primary']);

  const offered = page.locator('#offered');
  const add = page.getByRole('button', { name: 'Add “Zine” to my themes' });
  await expect(add).toBeVisible();
  await expect(offered.getByText('Zine', { exact: true })).toHaveCSS('font-family', /Courier New/);
  await shot('Offered');
  await add.click();
  await expect(offered.getByText('In your themes')).toBeVisible();
  const app = page.locator('#app');
  await expect(app.getByText('Zine', { exact: true }).first()).toBeVisible();
});
