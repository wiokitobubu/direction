// Tests de l'application de bureau (Electron), dans une vraie fenêtre.
//  - APPLICATION_EXE=chemin\vers\Simulateur de direction.exe : application construite (Windows) ;
//  - APPLICATION_DOSSIER=bureau : application lancée depuis les sources (développement).
// Sans l'une de ces variables, les tests sont ignorés.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron } from 'playwright-core';
import { RACINE } from './outils.mjs';

const EXE = process.env.APPLICATION_EXE;
const DOSSIER = process.env.APPLICATION_DOSSIER && path.resolve(RACINE, process.env.APPLICATION_DOSSIER);
const actif = !!(EXE || DOSSIER);
const exports = fs.mkdtempSync(path.join(os.tmpdir(), 'simulateur-exports-'));
let appli, fenetre;
const erreurs = [];

function lancement() {
  const env = { ...process.env, SIMULATEUR_DOSSIER_EXPORTS: exports };
  if (EXE) return { executablePath: EXE, env };
  const exe = createRequire(path.join(DOSSIER, 'package.json'))('electron');   // chemin du binaire Electron
  return { executablePath: exe, args: [DOSSIER], env };
}

describe('Application de bureau', { skip: !actif && 'APPLICATION_EXE ou APPLICATION_DOSSIER non défini' }, () => {
  before(async () => {
    appli = await electron.launch(lancement());
    fenetre = await appli.firstWindow();
    fenetre.on('pageerror', (e) => erreurs.push(e.message));
    fenetre.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    await fenetre.waitForFunction(() => window.Simulateur && Simulateur.sim.t > 300, null, { timeout: 30000 });
  });
  after(async () => { await appli?.close(); });

  test('la fenêtre s’ouvre, agrandie, sans menu, avec le simulateur en marche', async () => {
    assert.match(await fenetre.title(), /Simulateur d’angle de direction/);
    const etat = await appli.evaluate(({ BrowserWindow, Menu }) => {
      const f = BrowserWindow.getAllWindows()[0];
      return { visible: f.isVisible(), agrandie: f.isMaximized(), menu: Menu.getApplicationMenu() === null, fond: f.getBackgroundColor() };
    });
    assert.deepEqual(etat, { visible: true, agrandie: true, menu: true, fond: '#071326' });
    assert.match(await fenetre.textContent('#version'), /^\d+\.\d+\.\d+$/);
  });

  test('tous les modules s’affichent et le volant pilote la chaîne', async () => {
    for (const m of ['capteur', 'donnees', 'chaine', 'tours', 'diagnostic', 'quiz', 'synthese', 'accueil']) {
      await fenetre.evaluate((id) => Simulateur.afficher(id), m);
      await fenetre.waitForTimeout(150);
      assert.equal(await fenetre.evaluate(() => Simulateur.module), m);
    }
    await fenetre.evaluate(() => { Simulateur.sim.definirZero(); Simulateur.sim.definirCible(400); });
    await fenetre.waitForTimeout(1500);
    assert.equal(await fenetre.textContent('#m-tours'), '+1');
    assert.deepEqual(erreurs, []);
  });

  test('les exports PNG et CSV sont enregistrés directement sur le disque', async () => {
    await fenetre.evaluate(() => Simulateur.afficher('capteur'));
    await fenetre.waitForTimeout(300);
    await fenetre.click('[data-export="capteur"]');
    await fenetre.click('#b-csv');
    let fichiers = [];
    for (let i = 0; i < 50 && fichiers.length < 2; i++) { await fenetre.waitForTimeout(100); fichiers = fs.readdirSync(exports); }
    const png = fichiers.find((f) => f.endsWith('.png')), csv = fichiers.find((f) => f.endsWith('.csv'));
    assert.ok(png && csv, `fichiers : ${fichiers}`);
    const image = fs.readFileSync(path.join(exports, png));
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(image.readUInt32BE(16), 1920);
    assert.match(fs.readFileSync(path.join(exports, csv), 'utf8'), /^﻿Horodatage \(ms\);Identifiant;DLC/);
  });

  test('F11 bascule en plein écran, Échap en sort ; Ctrl + agrandit l’affichage', async () => {
    // Touches envoyées comme un vrai clavier (les touches simulées dans la page ne passent pas par
    // le processus principal, qui gère ces raccourcis).
    const touche = (keyCode, modifiers = []) => appli.evaluate(({ BrowserWindow }, [k, m]) => {
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      wc.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers: m });
      wc.sendInputEvent({ type: 'keyUp', keyCode: k, modifiers: m });
    }, [keyCode, modifiers]);
    const pleinEcran = () => appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
    await touche('F11');
    for (let i = 0; i < 40 && !(await pleinEcran()); i++) await fenetre.waitForTimeout(100);
    assert.equal(await pleinEcran(), true);
    await fenetre.waitForTimeout(800);
    await touche('Escape');
    for (let i = 0; i < 40 && (await pleinEcran()); i++) await fenetre.waitForTimeout(100);
    assert.equal(await pleinEcran(), false);
    const zoom = () => appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomLevel());
    await touche('=', ['control']);
    assert.equal(await zoom(), 0.5);
    await touche('0', ['control']);
    assert.equal(await zoom(), 0);
  });

  test('aucune navigation ni fenêtre vers l’extérieur', async () => {
    await fenetre.evaluate(() => { window.open('https://example.com'); });
    await fenetre.waitForTimeout(300);
    assert.equal(appli.windows().length, 1);
    assert.match(fenetre.url(), /^file:.*simulateur_angle_direction\.html/);
  });
});
