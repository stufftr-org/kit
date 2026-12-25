<script setup lang="ts">
// A component's example drawn live with the CDN bundle (split build): a post type in a composer,
// a page as a dashboard. Test mode (`setDryRun`) is on when the bundle loads: signed events are
// shown, never sent. The switch turns it off for every example until the page is reloaded.
// The theme menu tries the example in a theme; what was drawn tells the Styling section the
// component's element and parts (exampleStyling).

import { withBase } from 'vitepress';
import { onMounted, onUnmounted, ref } from 'vue';
import { componentId, exampleStyling, findDeep, reachableParts, THEMES } from './exampleStyling';

declare const __STUFFTR_DEV_CDN__: string;
declare const __STUFFTR_BUNDLE_URL__: string;

const props = defineProps<{ type: string; manifest: Record<string, unknown>; postType: boolean }>();
const frame = ref<HTMLElement>();
const failed = ref('');
const testMode = ref(true);
const themeLabel = ref('Default');

type Theme = Record<string, unknown>;
type Base = {
  setDryRun: (on: boolean) => void;
  isDryRun: () => boolean;
  getComponent: (id: string) => { tagName?: string } | undefined;
  applyTheme: (theme: Theme, target: HTMLElement) => () => void;
  themeCss: (theme: Theme, selector?: string) => string;
  registerStyles: (tag: string, css: string) => () => void;
};

/**
 * The CDN bundle's folder: the package's dist in dev; where the build says (the docs as a site of
 * their own), else the site's beside the docs
 */
const bundleRoot = (): string => {
  if (import.meta.env.DEV) return __STUFFTR_DEV_CDN__;
  if (__STUFFTR_BUNDLE_URL__) return __STUFFTR_BUNDLE_URL__;
  return new URL('../', new URL(withBase('/'), location.href)).href;
};

let loading: Promise<Base> | undefined;
const loadBundle = () => {
  loading ??= (async () => {
    const root = bundleRoot();
    const base: Base = await import(/* @vite-ignore */ `${root}split/base.js`);
    base.setDryRun(true);
    await import(/* @vite-ignore */ `${root}split/plugins.js`);
    await import(/* @vite-ignore */ `${root}split/dashboard.js`);
    return base;
  })();
  return loading;
};

/** Keeps every example's switch in step: the bundle fires this on each change */
const onDryRunChange = (event: Event) => {
  testMode.value = (event as CustomEvent<{ enabled: boolean }>).detail.enabled;
};

const setTestMode = async (on: boolean) => {
  (await loadBundle()).setDryRun(on);
};

/**
 * The component's element in the example (fields are drawn in a field frame) and the parts a page
 * reaches on it. Searched inside the example's own `<str-post>` or `<str-dashboard>`, which only
 * wraps it; counted again as relays' answers draw more
 */
const readParts = (base: Base) => {
  const tag = base.getComponent(componentId(props.type))?.tagName ?? 'str-field-frame';
  const wrapper = frame.value?.firstElementChild?.shadowRoot;
  const element = wrapper ? findDeep(wrapper, tag) : undefined;
  exampleStyling.type = props.type;
  exampleStyling.tag = tag;
  exampleStyling.parts = element ? [...reachableParts(element)].sort() : [];
};
const timers: ReturnType<typeof setTimeout>[] = [];

/**
 * The theme on the example only: its tokens on the frame, its parts' rules in every component's
 * shadow root, as a page's theme does (a rule on the frame can't reach parts inside components)
 */
let removeTheme = () => {};
const setTheme = async (label: string) => {
  const base = await loadBundle();
  removeTheme();
  themeLabel.value = label;
  const theme = THEMES.find((entry) => entry.label === label)?.theme;
  if (!theme || !frame.value) {
    removeTheme = () => {};
    return;
  }
  const removeTokens = base.applyTheme({ ...theme, parts: undefined }, frame.value);
  const parts = theme.parts ? base.themeCss({ parts: theme.parts }) : '';
  const removeParts = parts ? base.registerStyles('*', parts) : () => {};
  removeTheme = () => {
    removeTokens();
    removeParts();
  };
};

onMounted(async () => {
  window.addEventListener('stufftr:dry-run', onDryRunChange);
  try {
    const base = await loadBundle();
    testMode.value = base.isDryRun();
    const element = document.createElement(props.postType ? 'str-post' : 'str-dashboard');
    Object.assign(
      element,
      props.postType ? { manifest: props.manifest, mode: 'compose' } : { manifest: props.manifest }
    );
    frame.value?.replaceChildren(element);
    for (const delay of [1000, 4000, 10000]) timers.push(setTimeout(() => readParts(base), delay));
  } catch (error) {
    failed.value = String(error);
  }
});

onUnmounted(() => {
  window.removeEventListener('stufftr:dry-run', onDryRunChange);
  for (const timer of timers) clearTimeout(timer);
  removeTheme();
  exampleStyling.parts = undefined;
});
</script>

<template>
  <div class="live-example">
    <div class="live-example-bar">
      <label class="live-example-switch">
        <input
          type="checkbox"
          role="switch"
          :checked="testMode"
          @change="setTestMode(($event.target as HTMLInputElement).checked)"
        />
        Test mode
      </label>
      <span class="live-example-note">
        {{
          testMode
            ? 'What it would publish is signed and shown, never sent.'
            : 'Off: publishing sends to relays with your signer, until you reload the page.'
        }}
      </span>
      <label class="live-example-theme">
        Theme
        <select :value="themeLabel" @change="setTheme(($event.target as HTMLSelectElement).value)">
          <option v-for="entry in THEMES" :key="entry.label" :value="entry.label">
            {{ entry.label }}
          </option>
        </select>
      </label>
    </div>
    <div ref="frame" class="live-example-frame"></div>
    <p v-if="failed" class="live-example-note">The example couldn't load: {{ failed }}</p>
  </div>
</template>
