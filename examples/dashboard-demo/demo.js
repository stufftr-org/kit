/** Wires the page: the CDN bundle is at the site's root, as for the other plain HTML examples */

import {
  editManifest,
  followColorScheme,
  loadForRender,
  registerManifestAt,
  registerStyles,
  unstyled,
  validateAndCoordinate,
} from '../../stufftr.js';
import { exampleHeader } from '../shared/examplePage.js';
import { DEFAULT_THEME, GIG, GIG_MANIFEST, SCENE, ZINE_THEME } from './data.js';

const $ = (id) => document.getElementById(id);
exampleHeader($('example'), { folder: 'dashboard-demo', ui: { followColorScheme } });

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
// A manifest is written as a post of the manifest form; Publish shows its event instead of
// sending it, and the preview draws the page as written
const editor = $('manifest-editor');
const preview = $('editor-preview');
preview.manifest = SCENE;
editManifest(editor, SCENE).then(() => {
  const { unsigned } = editor.publisher;
  editor.publisher = Object.assign(
    async (request) => {
      $('dashboard-event').hidden = false;
      $('dashboard-event').textContent = json(unsigned(request));
      return { events: [], afterPublishErrors: [] };
    },
    { unsigned }
  );
});
editor.addEventListener('str-state-change', (e) => {
  const values = e.detail.state?.post;
  if (values) preview.manifest = editor.jsonCodec.toJson(values);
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
// The editor puts the theme on the page itself (`apply`); a site would keep `e.detail.theme`
const themeEditor = $('theme-editor');
themeEditor.presets = [
  { label: 'Zine', theme: ZINE_THEME },
  { label: 'Default', theme: DEFAULT_THEME },
];
themeEditor.theme = DEFAULT_THEME;

$('sample-post').event = unsigned({
  kind: 1,
  created_at: Math.floor(Date.now() / 1000),
  tags: [['t', 'punk']],
  content: `Last night at the cellar #punk\n\n${new URL('./photo.png', location.href)}`,
});

// What no theme carries: CSS added to every component, or none of their styles
const EXAMPLE_OVERRIDE =
  '.str-button {\n  text-transform: uppercase;\n  letter-spacing: 0.06em;\n}';
const override = $('style-override');
override.placeholder = EXAMPLE_OVERRIDE;
let removeOverride = () => {};
const applyOverride = () => {
  removeOverride();
  removeOverride = override.value.trim() ? registerStyles('*', override.value) : () => {};
};
override.addEventListener('input', applyOverride);
$('try-override').addEventListener('click', () => {
  override.value = EXAMPLE_OVERRIDE;
  applyOverride();
});
let restyle = () => {};
$('unstyled').addEventListener('change', (e) => {
  restyle();
  restyle = e.target.checked ? unstyled() : () => {};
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
