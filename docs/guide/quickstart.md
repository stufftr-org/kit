# In your own project

A page needs no installation: [one script tag](/guide/getting-started) has every component.
A project with a bundler uses the packages instead, and loads only what it imports.

::: warning Not on npm yet
The first release isn't out ([#47](https://github.com/stufftr-org/kit/issues/47)), so `npm install @stufftr/…` answers 404 today.
Until then, use the packages [from the repository](#from-the-repository), or the script tag.
:::

## Which package

| You build with | Install | Then |
| --- | --- | --- |
| HTML, or any framework that takes custom elements | `@stufftr/web` | [Posts and feeds](/guide/posts) |
| React or Next.js | `@stufftr/react` | [React and Next.js](/guide/react) |
| Your own UI, or a server | `@stufftr/posts`, `@stufftr/manifest`, `@stufftr/signer` | [Your own UI](/guide/headless) |

Install every package you import from, e.g. `@stufftr/ui` for `import '@stufftr/ui/ui.css'`; [Packages](/reference/packages) lists them all.
They are ES modules, with TypeScript types.

```ts
import '@stufftr/web';

document.body.insertAdjacentHTML('beforeend', '<str-post mode="compose"></str-post>');
```

## Fields of other packages

`@stufftr/web` and `@stufftr/react` know the fields of a normal note.
A post type with stars, a map or a date needs that field's package, and its stub imported once, anywhere in the app:

```ts
import '@stufftr/plugin-stars/stub';
import '@stufftr/plugin-geo/stub';
```

A stub is small: it says which field it is, and the field's code loads when a post type uses it.
[Fields](/guide/fields) has each field's package.

## From the repository

Build the packages once, beside your project:

```bash
git clone https://github.com/stufftr-org/kit
cd kit
pnpm install
pnpm build
```

**With Vite**, point your `package.json` at their folders; a rebuilt package is used at once:

```json
{
  "dependencies": {
    "@stufftr/react": "file:../kit/packages/react",
    "@stufftr/plugin-stars": "file:../kit/packages/plugin-stars"
  }
}
```

With React, also tell Vite to use your project's copy, or the app stops with "Cannot read properties of null (reading 'useRef')":

```ts
// vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
});
```

**With Next.js**, which doesn't build with such folders, or to give the packages to somebody else, pack them as npm would get them:

```bash
pnpm check:packages ../stufftr-packed
```

Then name the packed files in your `package.json`: what you import as `dependencies`, and every package under `overrides`, as they need each other.
This adds both; run it in your project, after `npm install` of anything else:

```js
// useStufftr.mjs: node useStufftr.mjs ../stufftr-packed @stufftr/react @stufftr/plugin-stars
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const [folder, ...wanted] = process.argv.slice(2);
const packed = Object.fromEntries(
  readdirSync(folder)
    .filter((file) => file.endsWith('.tgz'))
    .map((file) => [file.replace(/^stufftr-(.+)-\d+\.\d+\.\d+.*$/, '@stufftr/$1'), `file:${folder}/${file}`])
);
const project = JSON.parse(readFileSync('package.json', 'utf8'));
project.dependencies = {
  ...project.dependencies,
  ...Object.fromEntries(wanted.map((name) => [name, packed[name]])),
};
project.overrides = { ...project.overrides, ...packed };
writeFileSync('package.json', `${JSON.stringify(project, null, 2)}\n`);
```

```bash
node useStufftr.mjs ../stufftr-packed @stufftr/react @stufftr/plugin-stars
npm install
```

## The repository's examples

Each folder of [`examples/`](https://github.com/stufftr-org/kit/tree/main/examples) is an app to copy from; [Apps built on the kit](/guide/apps) shows them running.
After the build above:

```bash
cd examples/react-demo   # or nextjs-demo, basic, …
pnpm dev
```

## Next

- [Code examples](/guide/examples): a post type, an app around it, a form of your own
- [Sign-in](/guide/sign-in): what signs the posts
- [Putting it online](/guide/deploying)
