<script setup lang="ts">
// The Styling section's part that comes from the live example: the component's element, the
// parts a page reaches on it, and a theme and CSS rule for one of them (exampleStyling)
import { computed } from 'vue';
import { exampleStyling } from './exampleStyling';

const props = defineProps<{ type: string }>();

const ready = computed(
  () => exampleStyling.type === props.type && exampleStyling.parts !== undefined
);
const parts = computed(() => (ready.value ? (exampleStyling.parts ?? []) : []));
const tag = computed(() => exampleStyling.tag);
const isField = computed(() => tag.value === 'str-field-frame');
/** The part the samples style: a card, a button or the first there is */
const sample = computed(
  () =>
    ['card', 'button', 'input', 'header'].find((name) => parts.value.includes(name)) ??
    parts.value[0]
);
const themeCode = computed(() =>
  JSON.stringify(
    {
      parts: {
        [tag.value]: {
          [sample.value ?? 'container']: { 'box-shadow': '0 0 0 2px var(--str-color-primary)' },
        },
      },
    },
    null,
    2
  )
);
const cssCode = computed(
  () =>
    `${tag.value}::part(${sample.value}) {\n  box-shadow: 0 0 0 2px var(--str-color-primary);\n}`
);
</script>

<template>
  <div class="example-styling">
    <p v-if="!ready" class="live-example-note">Its parts show once the example above is drawn.</p>
    <template v-else>
      <p>
        It is drawn as <code>&lt;{{ tag }}&gt;</code><template v-if="isField">, the frame every field
        is drawn in, so these parts style every field</template>.
        <template v-if="parts.length > 0">The parts a page reaches on it, in the example above:</template>
        <template v-else>The example shows no parts on it: style it with the theme's tokens.</template>
      </p>
      <p v-if="parts.length > 0" class="example-styling-parts">
        <code v-for="part in parts" :key="part">{{ part }}</code>
      </p>
      <template v-if="sample">
        <p>A theme styles a part with its <code>parts</code> (a key per element, or <code>"*"</code> for all), in every component, also inside others:</p>
        <div class="language-json"><pre><code>{{ themeCode }}</code></pre></div>
        <p>The same as CSS on the page, for a <code>&lt;{{ tag }}&gt;</code> that is on the page itself:</p>
        <div class="language-css"><pre><code>{{ cssCode }}</code></pre></div>
      </template>
    </template>
  </div>
</template>
