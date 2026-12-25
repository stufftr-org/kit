import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import '@stufftr/ui/tokens.css';
import './style.css';
import LiveExample from './LiveExample.vue';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('LiveExample', LiveExample);
  },
} satisfies Theme;
