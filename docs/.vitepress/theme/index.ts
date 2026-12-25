import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme-without-fonts';
import '@stufftr/ui/tokens.css';
import './style.css';
import ExampleStyling from './ExampleStyling.vue';
import LiveExample from './LiveExample.vue';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('LiveExample', LiveExample);
    app.component('ExampleStyling', ExampleStyling);
  },
} satisfies Theme;
