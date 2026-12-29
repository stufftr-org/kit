// The CDN bundle (split build) for the live examples, loaded once, with test mode on

import { withBase } from 'vitepress';

declare const __STUFFTR_DEV_CDN__: string;
declare const __STUFFTR_BUNDLE_URL__: string;

export type Theme = Record<string, unknown>;
export type SampleEvent = { id: string; kind: number; pubkey: string; tags: string[][] };
type Filter = Record<string, unknown>;
export type Base = {
  setDryRun: (on: boolean) => void;
  isDryRun: () => boolean;
  getComponent: (id: string) => { tagName?: string } | undefined;
  applyTheme: (theme: Theme, target: HTMLElement) => () => void;
  themeCss: (theme: Theme, selector?: string) => string;
  registerStyles: (tag: string, css: string) => () => void;
  addReadSource: (source: {
    name: string;
    query: (filters: Filter[]) => Promise<SampleEvent[]>;
  }) => () => void;
  matchesFilter: (event: SampleEvent, filter: Filter) => boolean;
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

export const loadBundle = (): Promise<Base> => {
  loading ??= (async () => {
    const root = bundleRoot();
    const base: Base = await import(/* @vite-ignore */ `${root}split/base.js`);
    base.setDryRun(true);
    await import(/* @vite-ignore */ `${root}split/plugins.js`);
    await import(/* @vite-ignore */ `${root}split/dashboard.js`);
    await import(/* @vite-ignore */ `${root}split/ai.js`);
    return base;
  })();
  return loading;
};

let sampled = false;

/**
 * The docs' sample events as a read source of the page (once): every read asks it beside the
 * relays, so examples find the events their addresses name. Not test mode's log: nothing is
 * kept or published
 */
export const addSamples = (base: Base, samples: SampleEvent[]): void => {
  if (sampled) return;
  sampled = true;
  base.addReadSource({
    name: 'docs samples',
    query: async (filters) =>
      samples.filter((event) => filters.some((filter) => base.matchesFilter(event, filter))),
  });
};
