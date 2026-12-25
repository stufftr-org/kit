<script setup lang="ts">
// A component's example drawn live with the CDN bundle (split build): a post type in a composer,
// a page as a dashboard. Test mode (`setDryRun`) is on when the bundle loads: signed events are
// shown, never sent. The switch turns it off for every example until the page is reloaded.

import { withBase } from 'vitepress';
import { onMounted, onUnmounted, ref } from 'vue';

declare const __STUFFTR_DEV_CDN__: string;
declare const __STUFFTR_BUNDLE_URL__: string;

const props = defineProps<{ manifest: Record<string, unknown>; postType: boolean }>();
const frame = ref<HTMLElement>();
const failed = ref('');
const testMode = ref(true);

type Base = { setDryRun: (on: boolean) => void; isDryRun: () => boolean };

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
  } catch (error) {
    failed.value = String(error);
  }
});

onUnmounted(() => window.removeEventListener('stufftr:dry-run', onDryRunChange));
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
    </div>
    <div ref="frame" class="live-example-frame"></div>
    <p v-if="failed" class="live-example-note">The example couldn't load: {{ failed }}</p>
  </div>
</template>
