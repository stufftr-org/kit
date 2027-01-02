# Apps built on the kit

Apps built on the kit, each running online and with its code in the repository.
They are thin: they put the packages together, so their code shows what an app needs.

<script setup>
import { data as examples } from './apps.data.mjs';
</script>

<table>
  <thead><tr><th>Example</th><th>Shows</th><th></th></tr></thead>
  <tbody>
    <tr v-for="example in examples" :key="example.url">
      <td>{{ example.title }}</td>
      <td>{{ example.text }}</td>
      <td><a :href="example.url">Open</a> · <a :href="example.code">code</a></td>
    </tr>
  </tbody>
</table>

The [manifest creator](https://stufftr.org/kit/manifest-creator/) makes post types and other manifests without code.
Its examples are post types too; two sets of them that link each other are explained step by step: [places and venue pages](/guide/example-venues.md) and [beers and breweries](/guide/example-beers.md).

## Running them

```bash
pnpm install
pnpm build
pnpm --filter ./examples/basic dev
```

Each example's README says how it runs.
