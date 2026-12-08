'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   APPLICATION DE BUREAU (Windows)
   Ouvre le simulateur — le fichier HTML unique, inchangé — dans sa propre fenêtre,
   sans navigateur ni connexion. Les exports PNG et CSV vont dans « Téléchargements ».

   Raccourcis propres à l'application : F11 plein écran, Échap pour en sortir,
   Ctrl + / Ctrl − / Ctrl 0 pour agrandir, réduire ou rétablir l'affichage,
   F5 pour recharger (remise à zéro de la simulation).

   Autotest : « Simulateur-direction.exe --autotest=C:\chemin\resultat.json »
   ouvre la fenêtre, vérifie le simulateur, écrit le résultat et se ferme.
   ═════════════════════════════════════════════════════════════════════════════ */
const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const PAGE = path.join(__dirname, 'simulateur_angle_direction.html');
const argAutotest = process.argv.find((a) => a.startsWith('--autotest'));
const fichierAutotest = argAutotest ? (argAutotest.split('=')[1] || path.join(app.getPath('temp'), 'simulateur-autotest.json')) : null;
// Dossier des exports : Téléchargements, sauf pour les tests automatiques.
const dossierExports = () => process.env.SIMULATEUR_DOSSIER_EXPORTS
  || (fichierAutotest ? fs.mkdtempSync(path.join(app.getPath('temp'), 'simulateur-exports-')) : app.getPath('downloads'));

if (!fichierAutotest && !app.requestSingleInstanceLock()) app.quit();

let fenetre = null;
let dossier = null;
const telechargements = [];

/** Nom de fichier libre : « nom.png », sinon « nom (2).png », « nom (3).png »… */
function nomLibre(chemin) {
  if (!fs.existsSync(chemin)) return chemin;
  const { dir, name, ext } = path.parse(chemin);
  for (let i = 2; ; i++) {
    const essai = path.join(dir, `${name} (${i})${ext}`);
    if (!fs.existsSync(essai)) return essai;
  }
}

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#071326',
    autoHideMenuBar: true,
    title: 'Simulateur d’angle de direction',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  fenetre.once('ready-to-show', () => {
    if (!fichierAutotest) fenetre.maximize();
    fenetre.show();
  });

  // Rester dans l'application : aucune fenêtre ni navigation vers l'extérieur.
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fenetre.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });

  // Raccourcis de bureau.
  fenetre.webContents.on('before-input-event', (e, entree) => {
    if (entree.type !== 'keyDown') return;
    const ctrl = entree.control || entree.meta;
    const wc = fenetre.webContents;
    if (entree.key === 'F11') { fenetre.setFullScreen(!fenetre.isFullScreen()); e.preventDefault(); }
    else if (entree.key === 'Escape' && fenetre.isFullScreen()) fenetre.setFullScreen(false);
    else if (entree.key === 'F5' || (ctrl && entree.key.toLowerCase() === 'r')) { wc.reload(); e.preventDefault(); }
    else if (ctrl && (entree.key === '+' || entree.key === '=')) { wc.setZoomLevel(Math.min(3, wc.getZoomLevel() + 0.5)); e.preventDefault(); }
    else if (ctrl && entree.key === '-') { wc.setZoomLevel(Math.max(-3, wc.getZoomLevel() - 0.5)); e.preventDefault(); }
    else if (ctrl && entree.key === '0') { wc.setZoomLevel(0); e.preventDefault(); }
  });

  fenetre.loadFile(PAGE);
  if (fichierAutotest) lancerAutotest();
}

/* ── Autotest de l'exécutable (utilisé sur la machine Windows de GitHub) ───────── */
function lancerAutotest() {
  const erreurs = [];
  const fin = (resultat) => {
    try { fs.writeFileSync(fichierAutotest, JSON.stringify(resultat, null, 2)); } catch { /* rien */ }
    app.exit(resultat.ok ? 0 : 1);
  };
  const delai = setTimeout(() => fin({ ok: false, erreurs: [...erreurs, 'délai dépassé (90 s)'] }), 90000);
  fenetre.webContents.on('console-message', (e, niveau, message) => {
    const n = e && e.level !== undefined ? e.level : niveau;
    if (n === 3 || n === 'error') erreurs.push(`console : ${e && e.message !== undefined ? e.message : message}`);
  });
  fenetre.webContents.on('render-process-gone', (e, details) => erreurs.push(`moteur de rendu arrêté : ${details.reason}`));
  fenetre.webContents.once('did-finish-load', async () => {
    try {
      const page = await fenetre.webContents.executeJavaScript(`(async () => {
        const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let i = 0; i < 100 && !(window.Simulateur && Simulateur.sim.t > 300); i++) await attendre(100);
        const S = window.Simulateur;
        if (!S) return { ok: false, raison: 'simulateur absent' };
        const modules = ['accueil', 'capteur', 'donnees', 'chaine', 'tours', 'diagnostic', 'quiz', 'synthese'];
        const vus = [];
        for (const m of modules) { S.afficher(m); await attendre(200); if (S.module === m) vus.push(m); }
        S.afficher('donnees'); S.sim.definirCible(0); await attendre(800); S.sim.definirZero();
        S.sim.definirCible(400); await attendre(1500);
        const tours = S.sim.cpu.n;
        S.sim.injecter('hall', true); await attendre(300);
        const invalide = S.sim.cpu.valide === false && S.sim.reaction.niveau === 'coupee';
        S.sim.toutReparer(); await attendre(1500);
        S.afficher('capteur'); await attendre(300);
        S.exporterPNG('capteur'); S.exporterCSV();
        return { ok: true, version: S.VERSION, modules: vus.length, tours, invalide, valideApres: S.sim.cpu.valide, imagesParSeconde: Math.round(S.mesureImages.fps), msParImage: +S.mesureImages.calcul.toFixed(2) };
      })()`);
      // Attendre les deux fichiers exportés (PNG et CSV).
      for (let i = 0; i < 100 && telechargements.filter((t) => t.etat === 'completed').length < 2; i++) await new Promise((r) => setTimeout(r, 100));
      const fichiers = telechargements.filter((t) => t.etat === 'completed').map((t) => ({ nom: path.basename(t.chemin), octets: fs.statSync(t.chemin).size }));
      const png = fichiers.find((x) => x.nom.endsWith('.png')), csv = fichiers.find((x) => x.nom.endsWith('.csv'));
      const ok = page.ok && page.modules === 8 && page.tours === 1 && page.invalide && page.valideApres
        && !!png && png.octets > 50000 && !!csv && csv.octets > 1000 && erreurs.length === 0;
      clearTimeout(delai);
      fin({ ok, page, fichiers, erreurs, electron: process.versions.electron, plateforme: `${process.platform} ${process.arch}` });
    } catch (err) {
      clearTimeout(delai);
      fin({ ok: false, erreurs: [...erreurs, String(err)] });
    }
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  dossier = dossierExports();
  // Exports PNG et CSV : enregistrés directement, comme dans un navigateur.
  session.defaultSession.on('will-download', (e, item) => {
    const chemin = nomLibre(path.join(dossier, item.getFilename()));
    item.setSavePath(chemin);
    const suivi = { chemin, etat: 'progressing' };
    telechargements.push(suivi);
    item.once('done', (ev, etat) => { suivi.etat = etat; });
  });
  creerFenetre();
});

app.on('second-instance', () => {
  if (!fenetre) return;
  if (fenetre.isMinimized()) fenetre.restore();
  fenetre.focus();
});
app.on('window-all-closed', () => app.quit());
