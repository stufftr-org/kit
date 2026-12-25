// The CDN bundle (split build) for the live examples, loaded once, with test mode on

import { withBase } from 'vitepress';

declare const __STUFFTR_DEV_CDN__: string;

export type Base = { setDryRun: (on: boolean) => void; isDryRun: () => boolean };

/** The CDN bundle's folder: the Pages site's, beside the docs; the package's dist in dev */
const bundleRoot = (): string =>
  import.meta.env.DEV
    ? __STUFFTR_DEV_CDN__
    : new URL('../', new URL(withBase('/'), location.href)).href;

let loading: Promise<Base> | undefined;

export const loadBundle = (): Promise<Base> => {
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
