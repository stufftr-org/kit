// The app's service worker: stufftr's parts (@stufftr/pwa), from this site's root (GitHub
// Pages, PR previews; elsewhere https://stufftr.org/kit/pwa-sw.js). It keeps the app
// for offline and receives shares from other apps. A new version of the page: change 'v6'.
importScripts('../../pwa-sw.js');

StufftrPwa.startServiceWorker({
  app: 'pwa-share',
  // The split modules' shared parts (and Evolu once sync starts) are kept as they're used
  plan: StufftrPwa.precachePlan(
    [
      'index.html',
      'app.js',
      'manifest.webmanifest',
      'icon-192.png',
      'icon-512.png',
      '../../ui.css',
      '../shared/examplePage.css',
      '../shared/examplePage.js',
      '../../split/base.js',
      '../../split/pwa.js',
      '../../split/sync.js',
    ],
    'v6',
    'pwa-share'
  ),
  // The sign-in widget, kept for offline too
  sites: ['https://signer.shardsigner.com/'],
});
