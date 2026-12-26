import '@stufftr/ui/ui.css';
import { followColorScheme } from '@stufftr/ui/browser';
import '@stufftr/ui/web/segmented';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { exampleHeader } from '../../shared/examplePage.js';
import '../../shared/examplePage.css';
import App from './App';

const header = document.getElementById('example');
if (header) exampleHeader(header, { folder: 'react-demo', ui: { followColorScheme } });

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
