/** Wires the page: the CDN bundle is at the site's root, as for the other plain HTML examples */

import {
  applyTheme,
  loadForRender,
  registerManifestAt,
  validateAndCoordinate,
} from '../../stufftr.js';
import { DEFAULT_THEME, GIG, GIG_MANIFEST, SCENE, ZINE_THEME } from './data.js';

const $ = (id) => document.getElementById(id);
const json = (value) => JSON.stringify(value, null, 2);

// Nobody's key: the events are only shown
const NOBODY = '0'.repeat(64);
const unsigned = (event) => ({ ...event, id: NOBODY, pubkey: NOBODY, sig: '' });

// ── 1. The dashboard ─────────────────────────────────────────────────
const dashboard = $('dashboard');
const showState = () => {
  $('state').textContent = json(dashboard.state);
};
dashboard.manifest = SCENE;
dashboard.addEventListener('str-state-change', showState);
dashboard.updateComplete.then(showState);
$('scene-json').textContent = json(SCENE);

// ── 2. The editor ────────────────────────────────────────────────────
const editor = $('dashboard-composer');
editor.pubkey = NOBODY;
editor.manifest = SCENE;
editor.addEventListener('str-post-submit', (e) => {
  $('dashboard-event').hidden = false;
  $('dashboard-event').textContent = json(e.detail.event);
});

// ── 3. Layout and controls ───────────────────────────────────────────
const entries = [
  { id: 'home', label: 'Home', icon: 'place' },
  { id: 'events', label: 'Events', icon: 'date' },
  { id: 'off', label: 'Not yet', disabled: true },
];
$('tabs').tabs = [
  { id: 'one', label: 'One' },
  { id: 'two', label: 'Two' },
  { id: 'off', label: 'Not yet', disabled: true },
];
$('drawer').items = entries;
$('drawer-inline').items = entries;
for (const button of document.querySelectorAll('[data-drawer]')) {
  button.addEventListener('click', () => {
    $('drawer').position = button.dataset.drawer;
    $('drawer').show();
  });
}
const genres = ['Punk', 'Ska', 'Jazz', 'Noise'];
$('combo-one').options = genres;
$('combo-theme').options = genres;
$('combo-theme').value = 'Punk';
$('combo-many').options = [
  { value: 'punk', label: 'Punk', group: 'Loud' },
  { value: 'noise', label: 'Noise', group: 'Loud' },
  { value: 'jazz', label: 'Jazz', group: 'Quiet' },
  { value: 'folk', label: 'Folk', group: 'Quiet' },
];
for (const type of ['str-select', 'str-change', 'str-toggle', 'str-resize', 'str-collapse']) {
  for (const element of $('components').querySelectorAll(
    'str-tabs, str-split, str-drawer, str-date-picker, str-combo'
  )) {
    element.addEventListener(type, (e) => {
      $('last-event').textContent = `<${element.localName}> ${type}\n${json(e.detail)}`;
    });
  }
}

// ── 4. The theme ─────────────────────────────────────────────────────
const form = $('theme-form');
let theme = DEFAULT_THEME;
let removeTheme;

const useTheme = (next) => {
  theme = next;
  removeTheme?.();
  removeTheme = applyTheme(theme);
  for (const name of ['design', 'scheme', 'font', 'roundness', 'elevation']) {
    form.elements[name].value = theme[name];
  }
  form.elements.primary.value = theme.seeds.primary;
  $('theme-json').textContent = json(theme);
};
form.addEventListener('input', () => {
  const { design, scheme, font, primary, roundness, elevation } = form.elements;
  useTheme({
    ...theme,
    design: design.value,
    scheme: scheme.value,
    font: font.value,
    seeds: { ...theme.seeds, primary: primary.value },
    roundness: Number(roundness.value),
    elevation: Number(elevation.value),
  });
});
form.addEventListener('submit', (e) => e.preventDefault());
$('preset-zine').addEventListener('click', () => useTheme(ZINE_THEME));
$('preset-default').addEventListener('click', () => useTheme(DEFAULT_THEME));
useTheme(DEFAULT_THEME);

$('sample-post').event = unsigned({
  kind: 1,
  created_at: Math.floor(Date.now() / 1000),
  tags: [['t', 'punk']],
  content: `Last night at the cellar #punk\n\n${new URL('./photo.png', location.href)}`,
});

// ── 5. The gig ───────────────────────────────────────────────────────
// The post type drawn by <str-render>; its post (the loader's) makes the event, as publishing would
const gig = await loadForRender(GIG_MANIFEST);
// The view below draws it by its id
registerManifestAt(GIG_MANIFEST.id, GIG_MANIFEST);
const gigForm = $('gig-form');
gigForm.spec = gig.spec;
gigForm.post = gig.post;
gigForm.output = gig.output;
gigForm.state = { post: GIG };
gigForm.host = { mode: 'compose' };

const showGig = (formData) => {
  const made = validateAndCoordinate(gig.post, formData, {
    pubkey: NOBODY,
    selectedFormatId: '',
    dTag: 'demo-gig',
  });
  const problem = made.validationError;
  $('gig-problem').hidden = !problem;
  if (problem) {
    const texts = [...Object.values(problem.errors ?? {}), problem.message].filter(Boolean);
    $('gig-problem').textContent = `Can't be published yet: ${texts.join(' ')}`;
    return;
  }
  const event = made.bundle.events[0];
  $('gig-content').textContent = event.content;
  $('gig-tags').textContent = event.tags.map((tag) => JSON.stringify(tag)).join('\n');
  $('gig-view').event = unsigned(event);
};
gigForm.addEventListener('str-state-change', (e) => showGig(e.detail.state.post ?? {}));
showGig(GIG);
