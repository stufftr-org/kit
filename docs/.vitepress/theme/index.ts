import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme-without-fonts';
import '@stufftr/ui/tokens.css';
import './style.css';
import AppMenuExample from './AppMenuExample.vue';
import LiveExample from './LiveExample.vue';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('AppMenuExample', AppMenuExample);
    app.component('LiveExample', LiveExample);
  },
} satisfies Theme;
