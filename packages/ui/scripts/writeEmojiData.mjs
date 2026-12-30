// Puts the emoji into dist/emojiData.js itself: the package of the data has 30 MB (all languages),
// and browsers can't import JSON as they do modules.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const file = createRequire(import.meta.url).resolve(
  'emoji-picker-element-data/en/emojibase/data.json'
);
const data = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')));

writeFileSync(
  new URL('../dist/emojiData.js', import.meta.url),
  `/*! Emoji from emoji-picker-element-data (Apache-2.0), made of emojibase-data (MIT, © Miles Johnson) */\nexport const emojiData = JSON.parse(${JSON.stringify(data)});\n`
);
