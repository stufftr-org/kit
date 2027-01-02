<script setup lang="ts">
// The app menu's guide page: <str-app-nav> beside the page it opens

import { onMounted, ref } from 'vue';
import { loadBundle } from './bundle';

type Target = { id: string; section?: string };
type Page = { id: string; icon: string; manifest: unknown };

const frame = ref<HTMLElement>();
const failed = ref('');

const section = (label: string, text: string) => ({
  type: 'StrSection',
  props: { label },
  children: [text],
});
const text = (value: string) => ({
  type: 'StrButton',
  props: { label: value, variant: 'outlined' },
  children: [],
});
const page = (name: string, elements: Record<string, unknown>) => ({
  id: name,
  version: '1.0.0',
  metadata: { name },
  body: [{ format: 'json-render@0.24', spec: { root: 'page', state: {}, elements } }],
});

const pages: Page[] = [
  {
    id: 'gigs',
    icon: '🎸',
    manifest: page('Gigs', {
      page: { type: 'StrTabs', props: {}, children: ['month', 'venues'] },
      month: section('This month', 'monthText'),
      monthText: text('Gigs this month'),
      venues: section('Venues', 'venuesText'),
      venuesText: text('All venues'),
    }),
  },
  {
    id: 'beer',
    icon: '🍺',
    manifest: page('Beer reviews', {
      page: { type: 'StrTabs', props: {}, children: ['newest', 'breweries'] },
      newest: section('Newest', 'newestText'),
      newestText: text('Newest reviews'),
      breweries: section('By brewery', 'breweriesText'),
      breweriesText: text('All breweries'),
    }),
  },
];

onMounted(async () => {
  try {
    await loadBundle();
    const nav = document.createElement('str-app-nav');
    const shown = document.createElement('str-dashboard');
    const open = (target: Target) => {
      Object.assign(nav, { selected: target });
      Object.assign(shown, {
        anchors: false,
        manifest: pages.find((p) => p.id === target.id)?.manifest,
        section: target.section ?? [],
      });
    };
    Object.assign(nav, { items: pages });
    nav.addEventListener('str-menu-open', (e) => open((e as CustomEvent<Target>).detail));
    open({ id: 'gigs' });
    frame.value?.replaceChildren(nav, shown);
  } catch (error) {
    failed.value = String(error);
  }
});
</script>

<template>
  <div class="live-example">
    <div ref="frame" class="live-example-frame app-menu-example"></div>
    <p v-if="failed" class="live-example-note">The example couldn't load: {{ failed }}</p>
  </div>
</template>
