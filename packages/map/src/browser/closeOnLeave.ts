/**
 * @stufftr/map/browser - A `<details>` used as a menu: closed by Escape and a press elsewhere
 */

const closing = new WeakSet<Element>();

/** For the `ref` of the `<details>` */
export function closeOnLeave(menu?: Element | null): void {
  if (!(menu instanceof HTMLDetailsElement) || closing.has(menu)) return;
  closing.add(menu);
  const pressed = (event: Event) => {
    // Gone from the page while open: nothing to close
    if (!menu.isConnected) document.removeEventListener('pointerdown', pressed, true);
    else if (!event.composedPath().includes(menu)) menu.open = false;
  };
  menu.addEventListener('toggle', () => {
    // Capture: the map stops its own events
    if (menu.open) document.addEventListener('pointerdown', pressed, true);
    else document.removeEventListener('pointerdown', pressed, true);
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    event.stopPropagation();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  });
}
