// Copie le simulateur (fichier HTML unique de la racine du dépôt) dans l'application de bureau.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(ici, '..', 'simulateur_angle_direction.html');
fs.copyFileSync(source, path.join(ici, 'simulateur_angle_direction.html'));
console.log('simulateur_angle_direction.html copié dans bureau/');
