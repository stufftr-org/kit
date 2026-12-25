# Components

<script setup>
import { useData } from 'vitepress';
import { data } from './components.data.mjs';

// `.html` in the links where the site has it (the docs nsite: gateways don't add it)
const { site } = useData();
const ext = site.value.cleanUrls ? '' : '.html';
</script>

Every component a manifest can place, with its own page: what it is, a live example (unless it needs events no relay has), the example as HTML and as a manifest, its props, slots and events, and how to style it.
The pages are made from the components' contracts, the same ones the [manifest JSON Schema](https://stufftr-org.github.io/kit/manifest.schema.json) is made from, so they can't drift from the code.

<div v-for="group in data" :key="group.group">
  <h2 :id="group.group">{{ group.group }}</h2>
  <ul>
    <li v-for="component in group.components" :key="component.type">
      <a :href="`./${component.type}${ext}`"><code>{{ component.type }}</code></a>: {{ component.description }}
    </li>
  </ul>
</div>
