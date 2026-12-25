import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Empty default so index.html's %VITE_WEB3AUTH_CLIENT_ID% renders as "" (Nostr-only sign-in)
process.env.VITE_WEB3AUTH_CLIENT_ID ??= '';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  // PR previews: one file instead of hundreds, as relays refuse a site with too many (#845)
  build: process.env.PREVIEW_BUNDLED
    ? { rolldownOptions: { output: { codeSplitting: false } } }
    : {},
  plugins: [react()],
}));
