// Outils communs aux tests : chargement du noyau de simulation depuis le fichier HTML unique.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FICHIER_HTML = path.join(RACINE, 'simulateur_angle_direction.html');

/** Exécute le bloc <script id="noyau"> dans un contexte isolé et renvoie l'objet Noyau. */
export function chargerNoyau() {
  const html = fs.readFileSync(FICHIER_HTML, 'utf8');
  const m = html.match(/<script id="noyau">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('bloc <script id="noyau"> introuvable');
  const contexte = {};                     // le contexte a ses propres objets intégrés (Math, Intl…)
  vm.createContext(contexte);
  vm.runInContext(m[1], contexte, { filename: 'noyau.js' });
  return contexte.Noyau;
}

/** Copie dans le domaine courant (les tableaux du contexte isolé ont un autre prototype). */
export const tableau = (x) => Array.from(x);
