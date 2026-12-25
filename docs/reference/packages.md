# Packages

The kit is a set of packages: install only what a page uses.
The base has no UI, so an app can bring its own ([Your own UI](/guide/headless.md)); components are in `/web` (Lit) and `/react` entries.
Each package's README lists what it exports.
This list is made from the packages on each build.

<script setup>
import { data as groups } from './packages.data.mjs';
</script>

<template v-for="group in groups" :key="group.title">
  <h2 :id="group.title.toLowerCase().replace(/[^a-z]+/g, '-')">{{ group.title }}</h2>
  <table>
    <thead><tr><th>Package</th><th>What</th></tr></thead>
    <tbody>
      <tr v-for="pkg in group.packages" :key="pkg.name">
        <td><a :href="pkg.url"><code>{{ pkg.name }}</code></a><span v-if="!pkg.npm"> (not on npm)</span></td>
        <td>{{ pkg.text }}</td>
      </tr>
    </tbody>
  </table>
</template>
