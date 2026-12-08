// Génère les captures d'écran de la documentation (docs/images/) avec Chrome sans fenêtre.
// Usage : npm run captures   (Chrome doit être installé ; sinon CHROME_PATH=/chemin/vers/chrome)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sortie = path.join(racine, 'docs', 'images');
fs.mkdirSync(sortie, { recursive: true });
const url = pathToFileURL(path.join(racine, 'simulateur_angle_direction.html')).href;

const navigateur = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH, headless: true }
  : { channel: 'chrome', headless: true });

async function page(largeur, hauteur, options = {}) {
  const p = await navigateur.newPage({ viewport: { width: largeur, height: hauteur }, deviceScaleFactor: 1, ...options });
  await p.goto(url);
  await p.waitForFunction(() => window.Simulateur && Simulateur.sim.t > 200);
  return p;
}
const regler = (p, id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, String(v)]);
const attendre = (p, ms) => p.waitForTimeout(ms);
const capturer = async (p, nom) => { await p.screenshot({ path: path.join(sortie, nom) }); console.log('  docs/images/' + nom); };

const p = await page(1440, 900);
await regler(p, 'r-volant', 0); await attendre(p, 400);
await p.evaluate(() => Simulateur.sim.definirZero());
await regler(p, 'r-volant', 128); await attendre(p, 1200);
await capturer(p, 'accueil.png');

await p.evaluate(() => Simulateur.afficher('capteur'));
await regler(p, 'r-offset', 2.5); await attendre(p, 1200);
await capturer(p, 'module-01-capteur.png');
await regler(p, 'r-offset', 0);

await p.evaluate(() => Simulateur.afficher('chaine'));
await p.evaluate(() => Simulateur.choisirBloc(5)); await attendre(p, 800);
await capturer(p, 'module-03-chaine.png');

await p.evaluate(() => Simulateur.afficher('tours'));
await p.evaluate(() => Simulateur.sim.balayage(true)); await attendre(p, 7000);
await p.evaluate(() => Simulateur.sim.balayage(false));
await p.click('#b-alim'); await regler(p, 'r-volant', 437); await attendre(p, 1300); await p.click('#b-alim'); await attendre(p, 1500);
await capturer(p, 'module-04-multi-tours.png');
await p.click('#b-vernier'); await attendre(p, 300);

await p.evaluate(() => Simulateur.afficher('diagnostic'));
await regler(p, 'r-volant', -95); await attendre(p, 900);
await p.click('.panne[data-panne="hall"] .interrupteur'); await attendre(p, 2500);
await capturer(p, 'module-05-diagnostic.png');
await p.close();

const t = await page(390, 844, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await regler(t, 'r-volant', 200); await attendre(t, 900);
await t.evaluate(() => Simulateur.afficher('capteur')); await attendre(t, 900);
await capturer(t, 'telephone.png');
await navigateur.close();
