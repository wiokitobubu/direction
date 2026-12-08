// Tests dans un vrai navigateur (Chrome sans fenêtre, piloté par playwright-core) :
// critères d'acceptation du cahier des charges, exports, quiz, écrans, fluidité, hors ligne.
// Chrome est cherché à son emplacement habituel ; sinon, indiquer son chemin dans CHROME_PATH.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { FICHIER_HTML } from './outils.mjs';

const URL_PAGE = pathToFileURL(FICHIER_HTML).href;
const MODULES = ['accueil', 'capteur', 'donnees', 'chaine', 'tours', 'diagnostic', 'quiz', 'synthese'];
let navigateur;

before(async () => {
  navigateur = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH, headless: true }
    : { channel: 'chrome', headless: true });
});
after(async () => { await navigateur?.close(); });

/** Ouvre la page hors ligne : toute requête vers l'extérieur est bloquée et notée. */
async function ouvrir(options = {}) {
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...options });
  const page = await contexte.newPage();
  const erreurs = [], requetes = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (/^(file|data|blob):/.test(u)) return route.continue();
    requetes.push(u);
    return route.abort();
  });
  await page.goto(URL_PAGE);
  await page.waitForFunction(() => window.Simulateur && Simulateur.sim.t > 150);
  const fermer = () => contexte.close();
  return { page, erreurs, requetes, fermer };
}
const afficher = (page, id) => page.evaluate((m) => Simulateur.afficher(m), id);
const attendre = (page, ms) => page.waitForTimeout(ms);
async function regler(page, id, valeur) {
  await page.evaluate(([i, v]) => {
    const e = document.getElementById(i);
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
  }, [id, String(valeur)]);
}
const texteDe = (page, sel) => page.locator(sel).first().textContent();
/** Lit l'état de la simulation et l'affichage dans la même image (après la mise à jour de l'interface). */
const lireMemeImage = (page, fn) => page.evaluate((src) => new Promise((ok) => requestAnimationFrame(() => ok(new Function('return (' + src + ')()')()))), fn.toString());

describe('Chargement', () => {
  test('la page fonctionne hors ligne, sans erreur et sans aucune requête réseau', async () => {
    const { page, erreurs, requetes, fermer } = await ouvrir();
    for (const m of MODULES) { await afficher(page, m); await attendre(page, 250); }
    assert.deepEqual(erreurs, []);
    assert.deepEqual(requetes, []);
    assert.equal(await page.title(), 'Synthèse · Groupe 6');
    await fermer();
  });
  test('structure : identifiants uniques, tous ceux du script existent, pas de titre dans un bouton', async () => {
    const { page, fermer } = await ouvrir();
    const source = fs.readFileSync(FICHIER_HTML, 'utf8');
    const utilises = [...new Set([...source.matchAll(/\bel\('([\w-]+)'\)|getElementById\('([\w-]+)'\)|ecrire(?:HTML)?\('([\w-]+)'|pastille\('([\w-]+)'/g)].map((m) => m.slice(1).find(Boolean)))];
    const rapport = await page.evaluate((ids) => {
      const tous = [...document.querySelectorAll('[id]')].map((e) => e.id);
      return {
        doublons: tous.filter((id, i) => tous.indexOf(id) !== i),
        manquants: ids.filter((id) => !document.getElementById(id)),
        titresMalPlaces: [...document.querySelectorAll('button h1, button h2, button h3, button h4, button p, label h4, label p')].length,
      };
    }, utilises);
    assert.ok(utilises.length > 80, `${utilises.length} identifiants trouvés dans le script`);
    assert.deepEqual(rapport, { doublons: [], manquants: [], titresMalPlaces: 0 });
    await fermer();
  });
  test('interface en français, avec la question d’analyse et sa réponse encadrée', async () => {
    const { page, fermer } = await ouvrir();
    assert.equal(await page.getAttribute('html', 'lang'), 'fr');
    await afficher(page, 'synthese');
    assert.match(await texteDe(page, '#module-synthese .question'), /Comment le capteur fournit-il un angle absolu/);
    assert.ok(await page.locator('#reponse').isVisible());
    assert.match(await texteDe(page, '#reponse .conclusion'), /atan2\(By, Bx\)/);
    await fermer();
  });
});

describe('Critères d’acceptation (cahier des charges, § 5)', () => {
  test('glisser le volant met à jour Bx, By, l’angle, le code et la trame CAN sans décalage', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'capteur');
    const avant = await page.evaluate(() => ({ bx: Simulateur.sim.capteur.bx, trame: Simulateur.sim.can.derniere.octets.slice(0, 3).join() }));
    const b = await page.locator('#cv-volant').boundingBox();
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2, r = b.width * 0.38;
    await page.mouse.move(cx + r, cy);
    await page.mouse.down();
    for (let a = 0; a <= 120; a += 5) await page.mouse.move(cx + r * Math.cos(a * Math.PI / 180), cy - r * Math.sin(a * Math.PI / 180));
    await page.mouse.up();
    await attendre(page, 900);
    const v = await lireMemeImage(page, () => {
      const s = Simulateur.sim, N = Noyau, m = s.capteur;
      const t = (id) => document.getElementById(id).textContent;
      return {
        volant: s.volant.theta, bx: m.bx,
        affiche: [t('c-bx'), t('c-by'), t('c-theta'), t('m-code'), t('m-trame'), t('v-reel')],
        attendu: [`${N.nombre(m.bx, 2, true)} mT`, `${N.nombre(m.by, 2, true)} mT`, `${N.nombre(m.theta, 1)}°`, `${s.cpu.code}`,
          s.can.derniere.octets.map(N.octetHex).join(' '), `${N.nombre(s.volant.theta, 1, true)}°`],
        trame: s.can.derniere.octets.slice(0, 3).join(),
      };
    });
    assert.ok(v.volant > 90 && v.volant < 150, `rotation à gauche (sens trigonométrique) : ${v.volant}°`);
    assert.notEqual(v.bx, avant.bx);
    assert.notEqual(v.trame, avant.trame);
    assert.deepEqual(v.affiche, v.attendu);
    await fermer();
  });
  test('le clavier et le curseur tournent aussi le volant', async () => {
    const { page, fermer } = await ouvrir();
    await page.locator('#contenu').click({ position: { x: 5, y: 5 } });
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowRight');
    await attendre(page, 800);
    const theta = await page.evaluate(() => Simulateur.sim.volant.theta);
    assert.ok(Math.abs(theta - (30 - 45)) < 0.5, `θ = ${theta}`);
    await regler(page, 'r-volant', 250);
    await attendre(page, 900);
    assert.ok(Math.abs(await page.evaluate(() => Simulateur.sim.volant.theta) - 250) < 0.5);
    await fermer();
  });
  test('le bouton « zéro » recentre l’angle signé', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'donnees');
    await regler(page, 'r-volant', 57);
    await attendre(page, 900);
    assert.match(await texteDe(page, '#d-signe'), /^\+72,0°$/);
    await page.click('#b-zero');
    await attendre(page, 200);
    assert.match(await texteDe(page, '#d-signe'), /^[+−]?0,[01]°$/);
    assert.match(await texteDe(page, '#d-theta0'), /^7[12],\d\d°$/);
    await regler(page, 'r-volant', 57 - 100);
    await attendre(page, 900);
    assert.match(await texteDe(page, '#d-signe'), /^−(99,9|100,0|100,1)°$/);
    await fermer();
  });
  test('passer 360° incrémente le compteur de tours', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'donnees');
    await page.click('#b-zero');
    await afficher(page, 'tours');
    await regler(page, 'r-volant', 400);
    await attendre(page, 1300);
    assert.equal(await texteDe(page, '#m-tours'), '+1');
    assert.match(await texteDe(page, '#t-formule'), /360 × 1 = \+400,0°/);
    await regler(page, 'r-volant', -400);
    await attendre(page, 1600);
    assert.equal(await texteDe(page, '#m-tours'), '−1');
    assert.match(await texteDe(page, '#t-journal'), /Franchissement/);
    await fermer();
  });
  test('une panne force l’indicateur de validité à « invalide » avec un DTC', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'diagnostic');
    await page.click('.panne[data-panne="hall"] .interrupteur');
    await attendre(page, 400);
    assert.equal(await texteDe(page, '#g-validite'), 'Angle invalide');
    assert.equal(await texteDe(page, '#p-validite'), 'Invalide');
    assert.match(await texteDe(page, '#g-dtc'), /C0460-1C/);
    assert.ok(await page.locator('#r-coupee.actif').isVisible());
    assert.equal(await page.evaluate(() => Noyau.decoderMessage(Simulateur.sim.can.derniere.octets).valide), false);
    await page.click('#b-reparer');
    await attendre(page, 1500);
    assert.equal(await texteDe(page, '#g-validite'), 'Angle valide');
    assert.ok(await page.locator('#r-normale.actif').isVisible());
    assert.match(await texteDe(page, '#g-dtc'), /mémorisé/);
    await page.click('.panne[data-panne="bus"] .interrupteur');
    await attendre(page, 600);
    assert.match(await texteDe(page, '#g-dtc'), /U0126-00/);
    assert.ok(await page.locator('#r-degradee.actif').isVisible());
    await fermer();
  });
  test('les 5 blocs de la chaîne ECU sont visibles, animés et expliqués au clic', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'chaine');
    await attendre(page, 300);
    const toile = await page.locator('#cv-chaine').boundingBox();
    const boutons = page.locator('#chaine-boutons button');
    assert.equal(await boutons.count(), 5);
    for (let i = 1; i <= 5; i++) {
      const b = boutons.nth(i - 1), boite = await b.boundingBox();
      assert.ok(boite && boite.width > 40 && boite.x >= toile.x && boite.x + boite.width <= toile.x + toile.width + 1, `bloc ${i} visible`);
      await b.click();
      await attendre(page, 150);
      const visibles = await page.$$eval('.detail-bloc', (d) => d.filter((x) => x.offsetParent !== null).map((x) => x.dataset.bloc));
      assert.deepEqual(visibles, [String(i)]);
      assert.ok((await texteDe(page, `.detail-bloc[data-bloc="${i}"] p`)).length > 80, `explication du bloc ${i}`);
    }
    const image1 = await page.evaluate(() => document.getElementById('cv-chaine').toDataURL());
    await attendre(page, 250);
    const image2 = await page.evaluate(() => document.getElementById('cv-chaine').toDataURL());
    assert.notEqual(image1, image2, 'le signal circule (le schéma est animé)');
    await fermer();
  });
});

describe('Contenu des modules', () => {
  test('chaîne ECU : trame I²C, trame CAN 0x2A0 DLC 4, chronogramme et arbitrage', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'chaine');
    await attendre(page, 200);
    assert.equal(await page.locator('#i2c-octets .oct').count(), 17);
    assert.match(await texteDe(page, '#can-octets'), /2A0\s*identifiant\s*4\s*longueur/);
    await page.locator('#chaine-boutons button').nth(4).click();
    await attendre(page, 200);
    assert.match(await texteDe(page, '#can-resume'), /500 kbit\/s · 1 bit = 2 µs · \d+ bits dont \d+ de bourrage/);
    await page.locator('#chaine-boutons button').nth(3).click();
    await page.selectOption('#s-concurrent', '500');
    await attendre(page, 200);
    assert.match(await texteDe(page, '#can-arbitrage-txt'), /0x1F4 l’emporte au bit ID9/);
    await page.locator('#chaine-boutons button').nth(0).click();
    await page.click('#b-surtension');
    await attendre(page, 500);
    const [entree, sortie] = await page.evaluate(() => [...document.querySelectorAll('#p-crete-entree, #p-crete-sortie')].map((e) => parseFloat(e.textContent.replace(',', '.'))));
    assert.ok(entree > 40, `surtension visible en entrée : ${entree} V`);
    assert.ok(sortie < 5.5, `après protection : ${sortie} V`);
    await fermer();
  });
  test('multi-tours : coupure d’alimentation → ambiguïté affichée, levée par le vernier', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'tours');
    await page.click('#b-alim');
    await regler(page, 'r-volant', 437);
    await attendre(page, 1000);
    await page.click('#b-alim');
    await attendre(page, 250);
    assert.ok(await page.locator('#t-ambiguite').isVisible());
    assert.match(await texteDe(page, '#t-ambiguite'), /Ambiguïté de tour.*positions possibles/);
    assert.match(await texteDe(page, '#t-statut'), /Tour inconnu/);
    await page.click('#b-vernier');
    await attendre(page, 250);
    assert.equal(await page.locator('#t-ambiguite').isVisible(), false);
    assert.match(await texteDe(page, '#t-statut'), /Tour connu/);
    assert.match(await texteDe(page, '#m-total'), /^\+45\d,\d°$/);
    await fermer();
  });
  test('module 02 : 12 ou 14 bits, bits affichés, résolution', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'donnees');
    await attendre(page, 150);
    assert.equal(await page.locator('#d-bits .bit').count(), 12);
    await page.click('[data-resolution="14"]');
    await attendre(page, 150);
    assert.equal(await page.locator('#d-bits .bit').count(), 14);
    assert.equal(await texteDe(page, '#d-lsb'), '0,0220°');
    await fermer();
  });
  test('quiz : cinq questions, corrections expliquées, score final', async () => {
    const { page, fermer } = await ouvrir();
    await afficher(page, 'quiz');
    for (let i = 0; i < 5; i++) {
      assert.match(await texteDe(page, '#q-theme'), new RegExp(`Question ${i + 1} / 5`));
      await page.locator('#q-options button').first().click();
      assert.ok(await page.locator('#q-explication').isVisible());
      await page.click('#q-suivant');
    }
    assert.ok(await page.locator('#q-score').isVisible());
    assert.match(await texteDe(page, '#q-note'), /^[0-5] \/ 5$/);
    assert.equal(await page.locator('#q-recap li').count(), 5);
    await page.click('#q-nouveau');
    assert.match(await texteDe(page, '#q-theme'), /Question 1 \/ 5/);
    await fermer();
  });
});

describe('Exports', () => {
  test('capture PNG de chaque module (1920 × 1080)', async () => {
    const { page, fermer } = await ouvrir();
    for (const m of MODULES) {
      await afficher(page, m);
      await attendre(page, 250);
      const telechargement = page.waitForEvent('download');
      await page.click(m === 'accueil' ? '#b-png' : `[data-export="${m}"]`);
      const d = await telechargement;
      const png = fs.readFileSync(await d.path());
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `signature PNG (${m})`);
      assert.equal(png.readUInt32BE(16), 1920);
      assert.equal(png.readUInt32BE(20), 1080);
      assert.ok(png.length > 60000, `image non vide (${m}) : ${png.length} octets`);
      assert.match(d.suggestedFilename(), new RegExp(`${m}_\\d{4}-\\d\\d-\\d\\d_\\d\\d-\\d\\d-\\d\\d\\.png$`));
    }
    await fermer();
  });
  test('export CSV des trames CAN simulées', async () => {
    const { page, fermer } = await ouvrir();
    await attendre(page, 600);
    const telechargement = page.waitForEvent('download');
    await page.click('#b-csv');
    const d = await telechargement;
    const csv = fs.readFileSync(await d.path(), 'utf8');
    const lignes = csv.replace(/^﻿/, '').trim().split('\r\n');
    assert.match(lignes[0], /^Horodatage \(ms\);Identifiant;DLC;Octet 0/);
    assert.ok(lignes.length > 50, `${lignes.length} lignes`);
    assert.ok(lignes.slice(1).every((l) => l.split(';')[1] === '0x2A0'));
    assert.match(d.suggestedFilename(), /^trames_can_0x2A0_.*\.csv$/);
    await fermer();
  });
});

describe('Ergonomie, écrans et fluidité', () => {
  for (const [nom, w, h, mobile] of [['ordinateur 1366 × 768', 1366, 768, false], ['tablette 820 × 1180', 820, 1180, true], ['téléphone 390 × 844', 390, 844, true]]) {
    test(`${nom} : aucun défilement horizontal, volant toujours accessible`, async () => {
      const { page, erreurs, fermer } = await ouvrir({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
      for (const m of MODULES) {
        await afficher(page, m);
        await attendre(page, 200);
        const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(debord <= 0, `${m} : ${debord} px de trop`);
        const volant = await page.locator('#cv-volant').boundingBox();
        assert.ok(volant && volant.y >= 0 && volant.y + volant.height <= h + 1 && volant.width >= 60, `${m} : volant visible`);
      }
      assert.deepEqual(erreurs, []);
      await fermer();
    });
  }
  test('fluidité : le calcul d’une image tient largement dans le budget de 60 images/s', async () => {
    const { page, fermer } = await ouvrir();
    for (const m of ['capteur', 'chaine', 'tours', 'diagnostic']) {
      await afficher(page, m);
      await page.evaluate(() => { Simulateur.sim.balayage(true); });
      await attendre(page, 1200);
      const { calcul, fps } = await page.evaluate(() => Simulateur.mesureImages);
      assert.ok(calcul < 8, `${m} : ${calcul.toFixed(2)} ms par image`);
      assert.ok(fps > 30, `${m} : ${fps.toFixed(0)} images/s`);
    }
    await fermer();
  });
  test('raccourcis clavier : Page suivante, chiffres, Z, aide et taille du texte', async () => {
    const { page, fermer } = await ouvrir();
    await page.keyboard.press('PageDown');
    assert.equal(await page.evaluate(() => Simulateur.module), 'capteur');
    await page.keyboard.press('5');
    assert.equal(await page.evaluate(() => Simulateur.module), 'diagnostic');
    await page.keyboard.press('z');
    await attendre(page, 100);
    assert.equal(await page.evaluate(() => Simulateur.sim.cpu.zeroDefini), true);
    await page.keyboard.press('?');
    assert.ok(await page.locator('#aide').isVisible());
    await page.click('[data-taille="tres-grand"]');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '20px');
    await page.click('#b-fermer-aide');
    assert.equal(await page.locator('#aide').isVisible(), false);
    await fermer();
  });
});
