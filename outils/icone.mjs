// Dessine l'icône de l'application de bureau (bureau/ressources/icone.png, 512 × 512)
// à partir du logo du simulateur, avec Chrome sans fenêtre.
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#43f0dc"/><stop offset="1" stop-color="#18b5a6"/></linearGradient>
  <radialGradient id="f" cx="0.3" cy="0.2" r="1"><stop offset="0" stop-color="#14305a"/><stop offset="1" stop-color="#071326"/></radialGradient></defs>
  <rect x="1" y="1" width="62" height="62" rx="15" fill="url(#f)" stroke="rgba(45,226,207,.5)" stroke-width="0.7"/>
  <circle cx="32" cy="32" r="20" fill="none" stroke="url(#g)" stroke-width="5.4"/>
  <path d="M13 30h13M38 30h13M32 37v15" stroke="url(#g)" stroke-width="5" stroke-linecap="round"/>
  <circle cx="32" cy="31" r="6.2" fill="#ff8f3f"/>
</svg>`;
const navigateur = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const page = await navigateur.newPage({ viewport: { width: 512, height: 512 } });
await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
await page.locator('svg').screenshot({ path: path.join(racine, 'bureau', 'ressources', 'icone.png'), omitBackground: true });
await navigateur.close();
console.log('bureau/ressources/icone.png');
