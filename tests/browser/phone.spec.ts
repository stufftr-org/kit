/**
 * #729 "Phone, listed as not good yet in #684": the dashboard demo's split, agenda month view,
 * combo and date picker. Every project runs them; the 390 px ones are the phone, and the dark
 * ones check dark mode.
 */
import type { Locator, Page } from '@playwright/test';
import { DEMO } from './support/demo';
import { expect, test } from './support/fixtures';

/** A finger dragging from one point to another: real touch in Chromium, touch pointers elsewhere */
async function fingerDrag(
  page: Page,
  target: Locator,
  from: { x: number; y: number },
  to: { x: number; y: number }
): Promise<void> {
  const steps = 8;
  const at = (i: number) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  });
  if (page.context().browser()?.browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return;
  }
  const points = Array.from({ length: steps + 1 }, (_, i) => at(i));
  await target.evaluate((element, path) => {
    const init = (p: { x: number; y: number }) => ({
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId: 7,
      pointerType: 'touch',
      isPrimary: true,
      clientX: p.x,
      clientY: p.y,
    });
    const [first, ...rest] = path;
    if (!first) return;
    element.dispatchEvent(new PointerEvent('pointerdown', { ...init(first), buttons: 1 }));
    for (const p of rest) {
      const over = document.elementFromPoint(p.x, p.y) ?? element;
      for (const t of new Set([element, over, document])) {
        t.dispatchEvent(new PointerEvent('pointermove', { ...init(p), buttons: 1 }));
      }
    }
    const last = rest[rest.length - 1] ?? first;
    element.dispatchEvent(new PointerEvent('pointerup', init(last)));
    document.dispatchEvent(new PointerEvent('pointerup', init(last)));
  }, points);
}

/**
 * The contrast ratio (WCAG) of an element's text against its background, as drawn: from its
 * screenshot, the corner pixel's colour against the pixel farthest from it
 */
async function contrastOf(element: Locator): Promise<number> {
  const png = (await element.screenshot({ animations: 'disabled' })).toString('base64');
  return element.page().evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) return 0;
    context.drawImage(image, 0, 0);
    const { data: px } = context.getImageData(0, 0, image.width, image.height);
    const lum = (i: number) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(px[i] ?? 0) + 0.7152 * f(px[i + 1] ?? 0) + 0.0722 * f(px[i + 2] ?? 0);
    };
    const bg = lum(0);
    let text = bg;
    for (let i = 0; i < px.length; i += 4) {
      if (Math.abs(lum(i) - bg) > Math.abs(text - bg)) text = lum(i);
    }
    const [a, b] = [bg, text].sort((x, y) => y - x) as [number, number];
    return (a + 0.05) / (b + 0.05);
  }, png);
}

test("A split's panes on a narrow screen, and dragging its bar with a finger", async ({
  page,
  viewport,
  shot,
}) => {
  await page.goto(DEMO);
  const split = page.locator('#split');
  await split.scrollIntoViewIfNeeded();
  const start = split.locator('[slot="start"]').first();
  const end = split.locator('[slot="end"]').first();
  await expect(start).toBeVisible();
  await expect(end).toBeVisible();
  // Both panes stand in the window, side by side, each wide enough to read a few words
  const [s, e] = [await start.boundingBox(), await end.boundingBox()];
  expect(s && e && s.width > 60 && e.width > 60, 'both panes readable').toBe(true);
  expect(s && e && s.x + s.width <= e.x + 1, 'side by side').toBe(true);
  expect(e && e.x + e.width <= (viewport?.width ?? 0) + 1, 'inside the window').toBe(true);
  await shot('panes');

  const bar = split.getByRole('separator').first();
  const box = await bar.boundingBox();
  expect(box, 'the bar is drawn').toBeTruthy();
  if (!box) return;
  // A finger needs a target of 24 px at least (WCAG 2.5.8), the bar's own or its touch area
  const touchWidth = await bar.evaluate((b) => {
    const area = b.getBoundingClientRect();
    const before = getComputedStyle(b, '::before');
    const extra = before.content !== 'none' ? Number.parseFloat(before.width) || 0 : 0;
    return Math.max(area.width, extra);
  });
  expect.soft(touchWidth, 'the bar is wide enough for a finger').toBeGreaterThanOrEqual(24);

  const startWidth = s?.width ?? 0;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await fingerDrag(page, bar, from, { x: from.x + 60, y: from.y });
  await expect
    .poll(async () => (await start.boundingBox())?.width ?? 0, {
      message: 'the finger moved the bar',
    })
    .toBeGreaterThan(startWidth + 30);
  await shot('dragged');
});

test("The agenda's month view", async ({ page, viewport, shot }) => {
  await page.goto(DEMO);
  const scene = page.locator('#dashboard');
  await scene.scrollIntoViewIfNeeded();
  await scene.getByRole('tab', { name: 'Month' }).click();
  const month = scene.locator('str-calendar-agenda').filter({ visible: true }).last();
  await expect(month).toBeVisible();
  await month.scrollIntoViewIfNeeded();
  // The whole month inside the window: nothing cut off or scrolling sideways
  const box = await month.boundingBox();
  expect(
    box && box.x >= -1 && box.x + box.width <= (viewport?.width ?? 0) + 1,
    'inside the window'
  ).toBe(true);
  const table = month.getByRole('table').first();
  await expect(table).toBeVisible();
  const t = await table.boundingBox();
  expect(
    t && t.x >= -1 && t.x + t.width <= (viewport?.width ?? 0) + 1,
    'the month table inside the window'
  ).toBe(true);
  // Seven weekdays, each wide enough for a date
  const days = month.getByRole('columnheader');
  if ((await days.count()) > 0) {
    await expect(days).toHaveCount(7);
    for (const day of await days.all()) {
      expect(((await day.boundingBox())?.width ?? 0) > 20, 'a weekday column is readable').toBe(
        true
      );
    }
  }
  await shot('month');
});

test('Combo list and date picker in dark mode', async ({ page, dark, shot }) => {
  await page.goto(DEMO);
  const combo = page.locator('#combo-one');
  await combo.scrollIntoViewIfNeeded();
  await combo.getByRole('combobox').first().click();
  const option = page.getByRole('option').filter({ visible: true }).first();
  await expect(option).toBeVisible();
  const comboContrast = await contrastOf(option);
  await shot('combo list');
  await page.keyboard.press('Escape');

  const picker = page.locator('str-date-picker').first();
  await picker.scrollIntoViewIfNeeded();
  // A finger taps the calendar icon
  await picker.locator('[part~="calendar-icon"]').first().click();
  const calendar = page.locator('igc-calendar').filter({ visible: true }).first();
  await expect(calendar).toBeVisible();
  const cell = calendar.getByRole('gridcell').filter({ visible: true }).nth(10);
  await expect(cell).toBeVisible();
  const pickerContrast = await contrastOf(cell);
  await shot('date picker');

  // Readable text (WCAG AA, 4.5:1) in light and dark
  expect
    .soft(comboContrast, `combo list text contrast (${dark ? 'dark' : 'light'})`)
    .toBeGreaterThanOrEqual(4.5);
  expect
    .soft(pickerContrast, `date picker text contrast (${dark ? 'dark' : 'light'})`)
    .toBeGreaterThanOrEqual(4.5);
});
