// Vérifie l'application Windows construite (étape de GitHub Actions, après « npm run construire ») :
//  1. les tests de l'application dans une vraie fenêtre, sur l'application décompressée ;
//  2. l'autotest de l'exécutable portable final (celui qui est publié).
// Les résultats sont affichés en annotations GitHub (« ::notice » / « ::error »).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(racine, 'bureau', 'dist');
const encoder = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const annoter = (niveau, titre, message) => console.log(`::${niveau} title=${encoder(titre)}::${encoder(message)}`);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let echec = false;

// 1. Tests dans une vraie fenêtre
try {
  const dossier = path.join(dist, 'win-unpacked');
  const exe = fs.readdirSync(dossier).find((f) => f.endsWith('.exe') && !/^uninstall/i.test(f));
  if (!exe) throw new Error(`aucun .exe dans ${dossier}`);
  const r = spawnSync(process.execPath, ['--test', 'tests/application.test.mjs'], {
    cwd: racine, encoding: 'utf8', env: { ...process.env, APPLICATION_EXE: path.join(dossier, exe) }, timeout: 300000,
  });
  const sortie = `${r.stdout || ''}\n${r.stderr || ''}`;
  console.log(sortie);
  const resume = [...sortie.matchAll(/(tests|pass|fail|skipped) (\d+)\s*$/gm)].map((m) => `${m[1]} ${m[2]}`).join(' · ');
  const passes = +(sortie.match(/pass (\d+)\s*$/m) || [0, 0])[1];
  if (r.status !== 0 || passes !== 5) {
    echec = true;
    const lignes = sortie.split('\n').filter((l) => /not ok|✖|Error|attendu|obtenu|expected|actual/i.test(l)).slice(0, 25).join('\n');
    annoter('error', `Tests de l’application (${exe})`, `code ${r.status}${r.error ? ` (${r.error.message})` : ''} · ${resume}\n${lignes}`);
  } else {
    annoter('notice', `Tests de l’application (${exe})`, resume);
  }
} catch (err) {
  echec = true;
  annoter('error', 'Tests de l’application', err.stack || String(err));
}

// 2. Autotest de l'exécutable portable
try {
  const exe = fs.readdirSync(dist).find((f) => f.endsWith('.exe'));
  if (!exe) throw new Error(`aucun .exe dans ${dist}`);
  const resultat = path.join(os.tmpdir(), `autotest-${Date.now()}.json`);
  const enfant = spawn(path.join(dist, exe), [`--autotest=${resultat}`], { detached: true, stdio: 'ignore' });
  let erreurLancement = null;
  enfant.on('error', (e) => { erreurLancement = e; });
  enfant.unref();
  for (let i = 0; i < 240 && !fs.existsSync(resultat) && !erreurLancement; i++) await attendre(1000);
  if (erreurLancement) throw erreurLancement;
  if (!fs.existsSync(resultat)) throw new Error(`${exe} : aucun résultat d’autotest après 4 minutes`);
  await attendre(1500);
  const texte = fs.readFileSync(resultat, 'utf8');
  console.log(texte);
  const r = JSON.parse(texte);
  annoter(r.ok ? 'notice' : 'error', `Autotest de ${exe}`, JSON.stringify(r));
  if (!r.ok) echec = true;
} catch (err) {
  echec = true;
  annoter('error', 'Autotest de l’exécutable portable', err.stack || String(err));
}

process.exit(echec ? 1 : 0);
