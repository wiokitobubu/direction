// Tests du noyau de simulation (sans navigateur) : physique, données, bus, multi-tours,
// diagnostic, quiz, et critères d'acceptation du cahier des charges côté calcul.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chargerNoyau, tableau } from './outils.mjs';

const N = chargerNoyau();
const C = N.C;
const octets = (s) => [...new TextEncoder().encode(s)];
const proche = (a, b, tol, message) => assert.ok(Math.abs(a - b) <= tol, `${message ?? ''} attendu ${b} ± ${tol}, obtenu ${a}`);

/** Simulation prête : quelques millisecondes écoulées pour avoir une première trame. */
function simulation(graine = 7) {
  const s = N.creerSimulation({ graine });
  s.avancer(50);
  return s;
}

describe('Outils et formatage', () => {
  test('angles ramenés dans [0 ; 360[ et [−180 ; +180[', () => {
    assert.equal(N.ramener360(-10), 350);
    assert.equal(N.ramener360(720), 0);
    assert.equal(N.ramener180(180), -180);
    assert.equal(N.ramener180(190), -170);
    assert.equal(N.ramener180(-181), 179);
  });
  test('nombres à la française : virgule, vrai signe moins, pas de « −0 »', () => {
    assert.equal(N.nombre(-1.5, 1), '−1,5');
    assert.equal(N.nombre(2.25, 2, true), '+2,25');
    assert.equal(N.nombre(-0.04, 1), '0,0');
    assert.match(N.nombre(1234.5, 1), /^1\s1234,5$|^1[  ]234,5$/);
    assert.equal(N.nombre(NaN), '—');
  });
  test('générateur pseudo-aléatoire reproductible et loi normale centrée réduite', () => {
    const a = N.generateur(42), b = N.generateur(42);
    for (let i = 0; i < 10; i++) assert.equal(a.aleatoire(), b.aleatoire());
    const g = N.generateur(1);
    let somme = 0, carres = 0;
    for (let i = 0; i < 20000; i++) { const x = g.gauss(); somme += x; carres += x * x; }
    proche(somme / 20000, 0, 0.03, 'moyenne');
    proche(Math.sqrt(carres / 20000), 1, 0.03, 'écart type');
  });
});

describe('Module 01 — capteur à effet Hall', () => {
  test('capteur idéal : atan2(By, Bx) redonne exactement l’angle de l’aimant sur 360°', () => {
    for (let a = 0; a < 360; a += 0.5) {
      const m = N.mesurerCapteur(a);
      proche(N.ramener180(m.theta - a), 0, 1e-9, `angle ${a}`);
      proche(m.amplitude, C.B_NOMINAL, 1e-9, 'amplitude');
      assert.ok(m.amplitudeOk && m.modeCommunOk && m.autoTestOk);
    }
  });
  test('Bx = B·cos θ et By = B·sin θ, mesures différentielles des paires opposées', () => {
    const m = N.mesurerCapteur(30);
    proche(m.bx, 40 * Math.cos(Math.PI / 6), 1e-9);
    proche(m.by, 40 * Math.sin(Math.PI / 6), 1e-9);
    proche((m.hall[0] - m.hall[2]) / 2, m.bx, 1e-12);
    proche((m.hall[1] - m.hall[3]) / 2, m.by, 1e-12);
    proche(m.modeCommun[0], 0, 1e-9); proche(m.modeCommun[1], 0, 1e-9);
  });
  test('atan2 couvre les quatre quadrants (arctan seul se tromperait de 180°)', () => {
    for (const a of [45, 135, 225, 315]) proche(N.mesurerCapteur(a).theta, a, 1e-9);
  });
  test('un offset sur la voie X donne une erreur d’angle d’environ asin(offset / B)', () => {
    for (const off of [2, 4, 8]) {
      const c = N.courbesTour({ offset: off }, 721);
      proche(c.erreurMax, Math.asin(off / 40) * (180 / Math.PI), 0.05, `offset ${off}`);
    }
  });
  test('un offset ne déclenche pas le contrôle de mode commun (il est différentiel)', () => {
    assert.ok(N.mesurerCapteur(10, { offset: 6 }).modeCommunOk);
  });
  test('l’excentricité crée une erreur qui croît avec le désalignement', () => {
    const e = [0, 0.3, 0.6, 0.9].map((x) => N.courbesTour({ excentricite: x }).erreurMax);
    proche(e[0], 0, 1e-9);
    for (let i = 1; i < e.length; i++) assert.ok(e[i] > e[i - 1], `erreur croissante ${e}`);
    assert.ok(e[3] > 4, 'erreur nettement visible à 0,9 mm');
  });
  test('la panne « aimant désaligné » sort l’amplitude de la fenêtre sur tout le tour', () => {
    for (let a = 0; a < 360; a += 5) assert.equal(N.mesurerCapteur(a, C.PANNE_AIMANT).amplitudeOk, false, `angle ${a}`);
  });
  test('un élément Hall perdu fait échouer l’auto-test et fausse l’angle', () => {
    const m = N.mesurerCapteur(30, { elementPerdu: 0 });
    assert.equal(m.autoTestOk, false);
    assert.ok(Math.abs(m.erreur) > 5);
  });
  test('le bruit fait trembler l’angle d’environ σ / (√2·B)', () => {
    const rng = N.generateur(3), erreurs = [];
    for (let i = 0; i < 4000; i++) erreurs.push(N.mesurerCapteur(60, { bruit: 2 }, rng).erreur);
    const sigma = Math.sqrt(erreurs.reduce((s, x) => s + x * x, 0) / erreurs.length);
    proche(sigma, N.bruitAngulaire(2), 0.15);
  });
});

describe('Module 02 — nature des données', () => {
  test('code N = round(θ / 360 × 2ⁿ) sur 12 et 14 bits', () => {
    assert.equal(N.coder(180, 12), 2048);
    assert.equal(N.coder(90, 14), 4096);
    assert.equal(N.coder(359.99, 12), 0);              // 4096 ramené à 0 : un tour
    assert.equal(N.coder(0.05, 12), 1);
    proche(N.pasQuantification(12), 0.087890625, 1e-12);
    proche(N.pasQuantification(14), 0.02197265625, 1e-12);
  });
  test('l’erreur de quantification ne dépasse jamais un demi-pas', () => {
    for (const n of [12, 14]) for (let a = 0; a < 360; a += 0.0137) {
      const e = Math.abs(N.ramener180(N.decoder(N.coder(a, n), n) - a));
      assert.ok(e <= N.pasQuantification(n) / 2 + 1e-9);
    }
  });
  test('angle signé θs = θ − θ0 ramené dans [−180° ; +180°[', () => {
    assert.equal(N.angleSigne(10, 350), 20);
    assert.equal(N.angleSigne(350, 10), -20);
    assert.equal(N.angleSigne(190, 10), -180);
    assert.equal(N.angleSigne(15, 15), 0);
  });
});

describe('Module 03 — liaison I²C et bus CAN', () => {
  test('CRC-8 SAE J1850 : valeur de contrôle standard 0x4B', () => {
    assert.equal(N.crc8(octets('123456789')), 0x4B);
  });
  test('CRC-15 du CAN : valeur de contrôle standard 0x059E', () => {
    assert.equal(N.crc15(N.bitsOctets(octets('123456789'))), 0x059E);
  });
  test('réponse du capteur : état, angle sur deux octets, CRC-8 qui détecte toute erreur d’un bit', () => {
    const r = N.reponseCapteur(0x07, 0x0ABC);
    assert.deepEqual(tableau(r.slice(0, 3)), [0x07, 0x0A, 0xBC]);
    assert.equal(N.crc8(r.slice(0, 3)), r[3]);
    for (let o = 0; o < 4; o++) for (let b = 0; b < 8; b++) {
      const x = tableau(r); x[o] ^= 1 << b;
      assert.notEqual(N.crc8(x.slice(0, 3)), x[3], `bit ${b} de l’octet ${o}`);
    }
  });
  test('lecture I²C : adresse 0x36 en écriture puis en lecture, registre, données, NACK, STOP', () => {
    const s = N.segmentsI2C([1, 2, 3, 4]);
    assert.deepEqual(tableau(s.map((x) => x.type)), ['S', 'octet', 'ack', 'octet', 'ack', 'Sr', 'octet', 'ack', 'octet', 'ack', 'octet', 'ack', 'octet', 'ack', 'octet', 'ack', 'P']);
    assert.equal(s[1].valeur, 0x6C);
    assert.equal(s[3].valeur, C.REGISTRE_I2C);
    assert.equal(s[6].valeur, 0x6D);
    assert.equal(s[15].valeur, 1, 'NACK du maître après le dernier octet');
  });
  test('bourrage : jamais six bits identiques, et le récepteur retrouve les bits d’origine', () => {
    const rng = N.generateur(5);
    for (let k = 0; k < 300; k++) {
      const bits = Array.from({ length: 80 }, () => (rng.aleatoire() < (k % 3 === 0 ? 0.9 : 0.5) ? 1 : 0));
      const b = tableau(N.bourrer(bits));
      assert.doesNotMatch(b.join(''), /000000|111111/);
      assert.deepEqual(tableau(N.debourrer(b)), bits);
    }
  });
  test('trame 0x2A0 : champs, DLC = 4, CRC vérifiable, bits de bourrage marqués', () => {
    const o = [0x01, 0x96, 0x07, 0x3A];
    const t = N.construireTrame(C.ID_CAN, o);
    const brut = t.brut.join('');
    assert.equal(brut.slice(0, 1), '0', 'SOF dominant');
    assert.equal(brut.slice(1, 12), '01010100000', 'identifiant 0x2A0');
    assert.equal(brut.slice(12, 15), '000', 'RTR, IDE, r0');
    assert.equal(brut.slice(15, 19), '0100', 'DLC = 4');
    assert.equal(brut.slice(19, 51), N.bitsOctets(o).join(''));
    assert.equal(N.crc15(t.brut), 0, 'message + CRC : reste nul chez le récepteur');
    const zone = t.flux.filter((x) => x.champ !== 'DEL CRC' && !['ACK', 'DEL ACK', 'EOF', 'IFS'].includes(x.champ));
    assert.deepEqual(tableau(N.debourrer(zone.map((x) => x.bit))), tableau(t.brut));
    assert.equal(t.flux.filter((x) => x.bourrage).length, t.nbBourrage);
    const ack = t.flux.find((x) => x.champ === 'ACK');
    assert.equal(ack.bit, 1, 'l’émetteur laisse le bit ACK récessif');
    assert.equal(ack.lu, 0, 'le récepteur acquitte (bit dominant sur le bus)');
    proche(t.dureeUs, t.flux.length * 2, 1e-9, 'à 500 kbit/s');
  });
  test('trame en erreur : bit perturbé chez le récepteur, pas d’ACK, drapeau d’erreur', () => {
    const t = N.construireTrame(C.ID_CAN, [0, 0, 0, 0], { erreur: 'crc', bitPerturbe: 25 });
    const p = t.flux.find((x) => x.perturbe);
    assert.ok(p && p.lu !== p.bit);
    assert.equal(t.flux.find((x) => x.champ === 'ACK').bit, 1);
    assert.equal(t.flux.filter((x) => x.champ === 'Erreur').length, 6);
  });
  test('message : angle signé 16 bits à 0,1 °/bit, validité, compteur, valeur de substitution', () => {
    for (const a of [0, 12.3, -12.3, 437.5, -899.9, 900]) {
      const o = N.encoderMessage({ angleTotal: a, valide: true, zeroDefini: true, toursInitialises: true, compteur: 7 });
      const m = N.decoderMessage(o);
      proche(m.angle, a, 0.05, `angle ${a}`);
      assert.ok(m.valide && m.zeroDefini && m.toursInitialises);
      assert.equal(m.compteur, 7);
    }
    assert.deepEqual(tableau(N.encoderMessage({ angleTotal: -1, valide: true, zeroDefini: false, toursInitialises: true, compteur: 0 }).slice(0, 2)), [0xFF, 0xF6]);
    const inv = N.encoderMessage({ angleTotal: 10, valide: false, zeroDefini: false, toursInitialises: false, compteur: 300 });
    assert.deepEqual(tableau(inv), [0x7F, 0xFF, 0x00, 300 & 0xFF]);
    assert.equal(N.decoderMessage(inv).angle, null);
  });
  test('arbitrage : le plus petit identifiant gagne au premier bit différent', () => {
    const a = N.arbitrage(0x2A0, 0x1F4);
    assert.equal(a.gagnant, 0x1F4);
    assert.equal(a.bitDecisif, 1, 'ID9');
    assert.equal(N.arbitrage(0x2A0, 0x3C0).gagnant, 0x2A0);
    assert.equal(N.arbitrage(0x2A0, 0x29F).gagnant, 0x29F);
    assert.deepEqual(tableau(a.bus), tableau(a.bitsA).map((b, i) => b & a.bitsB[i]));
  });
  test('entrée de l’ECU : la surtension de +40 V reste sous 5,5 V après TVS et filtre RC', () => {
    let vout = 5, crete = 0, creteEntree = 0;
    for (let t = 0; t < 600; t++) {
      const v = 5 + N.impulsion(t, 50, 40);
      creteEntree = Math.max(creteEntree, v);
      vout = N.filtrerRC(vout, N.ecreter(v), 1);
      crete = Math.max(crete, vout);
    }
    proche(creteEntree, 45, 0.5, 'crête en entrée');
    assert.ok(crete < 5.5, `crête après protection ${crete}`);
    assert.ok(crete > 5.05, 'la perturbation reste visible');
  });
});

describe('Module 04 — plusieurs tours', () => {
  test('vernier 60 / 20 / 21 dents : angle absolu retrouvé sur toute la course', () => {
    proche(N.PERIODE_VERNIER, 2520, 1e-9, 'période de 7 tours');
    for (let a = -C.BUTEE; a <= C.BUTEE; a += 3.7) {
      const v = N.anglesVernier(a);
      proche(N.resoudreVernier(v.phi1, v.phi2).fin, a, 1e-6, `angle ${a}`);
    }
  });
  test('vernier : reste juste avec un bruit de 0,2° sur chaque capteur', () => {
    const rng = N.generateur(11);
    for (let a = -C.BUTEE; a <= C.BUTEE; a += 11.3) {
      const v = N.anglesVernier(a, rng, 0.2);
      proche(N.resoudreVernier(v.phi1, v.phi2).fin, a, 0.5, `angle ${a}`);
    }
  });
});

describe('Simulation complète — critères d’acceptation du cahier des charges', () => {
  test('tourner le volant met à jour Bx, By, l’angle, le code et la trame CAN', () => {
    const s = simulation();
    const avant = { bx: s.capteur.bx, by: s.capteur.by, theta: s.capteur.theta, code: s.cpu.code, trame: tableau(s.can.derniere.octets) };
    s.definirCible(123); s.avancer(1500);
    assert.notEqual(s.capteur.bx, avant.bx);
    assert.notEqual(s.capteur.by, avant.by);
    proche(s.capteur.theta, N.ramener360(123 + C.ANGLE_MONTAGE), 0.01);
    assert.equal(s.cpu.code, N.coder(s.capteur.theta, 12));
    assert.notDeepEqual(tableau(s.can.derniere.octets.slice(0, 2)), avant.trame.slice(0, 2));
    proche(N.decoderMessage(s.can.derniere.octets).angle, s.cpu.total, 0.06);
  });
  test('la trame part toutes les 10 ms (100 trames par seconde)', () => {
    const s = simulation();
    const n0 = s.can.journal.length;
    s.avancer(1000);
    assert.equal(s.can.journal.length - n0, 100);
  });
  test('le bouton « zéro » recentre l’angle signé et l’angle total', () => {
    const s = simulation();
    s.definirCible(57); s.avancer(1200);
    assert.ok(s.definirZero());
    s.avancer(20);
    proche(s.cpu.thetaS, 0, N.pasQuantification(12));
    proche(s.cpu.total, 0, N.pasQuantification(12));
    s.definirCible(57 + 30); s.avancer(1000);
    proche(s.cpu.thetaS, 30, 0.1);
    assert.equal(N.decoderMessage(s.can.derniere.octets).zeroDefini, true);
  });
  test('passer 360° incrémente le compteur de tours, et le décrémente dans l’autre sens', () => {
    const s = simulation();
    s.definirZero();
    s.definirCible(400); s.avancer(2000);
    assert.equal(s.cpu.n, 1);
    proche(s.cpu.total, 400, 0.2);
    s.definirCible(-750); s.avancer(3000);
    assert.equal(s.cpu.n, -2);
    proche(s.cpu.total, -750, 0.2);
    assert.equal(s.erreurTours(), 0);
  });
  const PANNES = [
    ['hall', 'C0460-1C', 'coupee', true],
    ['aimant', 'C0460-29', 'degradee', true],
    ['i2c', 'C0460-08', 'degradee', true],
    ['crc', 'U0428-00', 'degradee', false],
    ['bus', 'U0126-00', 'degradee', false],
  ];
  for (const [panne, dtc, reaction, angleInvalide] of PANNES) {
    test(`panne « ${panne} » : DTC ${dtc}, assistance ${reaction}, puis retour à la normale`, () => {
      const s = simulation(13);
      s.definirCible(200);
      s.injecter(panne, true);
      s.avancer(2500);
      assert.ok(s.dtc().some((m) => m.code === dtc && m.confirme), `DTC ${dtc} attendu, obtenu ${s.dtc().map((m) => m.code)}`);
      assert.equal(s.reaction.niveau, reaction);
      if (angleInvalide) {
        assert.equal(s.cpu.valide, false, 'indicateur de validité forcé à « invalide »');
        assert.equal(N.decoderMessage(s.message()).valide, false);
      }
      s.toutReparer();
      s.avancer(3000);
      assert.equal(s.cpu.valide, true);
      assert.equal(s.reaction.niveau, 'normale');
      assert.ok(s.dtc().some((m) => m.code === dtc && !m.actif), 'le DTC reste mémorisé une fois le défaut disparu');
      s.effacerDTC();
      assert.equal(s.dtc().length, 0);
    });
  }
  test('erreur CRC répétée : le compteur d’erreurs monte jusqu’au bus off, puis l’ECU reprend', () => {
    const s = simulation(21);
    s.injecter('crc', true);
    let maxTec = 0;
    for (let i = 0; i < 400; i++) { s.avancer(10); maxTec = Math.max(maxTec, s.can.tec); }
    assert.ok(s.can.busOffs >= 1, 'au moins un bus off');
    assert.ok(maxTec >= 128, 'état d’erreur passive atteint');
    assert.ok(s.dtc().some((m) => m.code === 'U0073-00'));
  });
  test('bus coupé : plus d’acquittement, l’ECU reste en erreur passive (TEC bloqué à 128)', () => {
    const s = simulation(4);
    s.injecter('bus', true);
    s.avancer(2000);
    assert.equal(s.can.etat, 'passif');
    assert.ok(s.can.tec >= 128 && s.can.tec < 256);
  });
  test('deux pannes sur des fonctions différentes coupent l’assistance', () => {
    const s = simulation(8);
    s.injecter('aimant', true); s.injecter('bus', true);
    s.avancer(2500);
    assert.equal(s.reaction.niveau, 'coupee');
  });
  test('coupure d’alimentation : compteur perdu, tour ambigu, positions candidates, vernier', () => {
    const s = simulation(9);
    s.definirZero();
    s.basculerAlimentation(false); s.avancer(20);
    assert.equal(s.reaction.niveau, 'coupee', 'plus d’assistance électrique hors tension');
    s.definirCible(437); s.avancer(2500);
    s.basculerAlimentation(true); s.avancer(50);
    assert.equal(s.cpu.toursInitialises, false);
    assert.equal(s.erreurTours(), -1, 'l’ECU suppose n = 0 : un tour de moins');
    const c = tableau(s.candidats());
    assert.ok(c.length >= 4, `positions possibles : ${c}`);
    assert.ok(c.some((a) => Math.abs(a - 437) < 1), 'la vraie position fait partie des candidats');
    assert.equal(s.reaction.niveau, 'degradee');
    assert.equal(N.decoderMessage(s.message()).toursInitialises, false);
    const r = s.leverAmbiguite();
    proche(r.fin, 437, 0.5);
    s.avancer(200);
    assert.equal(s.cpu.toursInitialises, true);
    assert.equal(s.erreurTours(), 0);
    proche(s.cpu.total, 437, 0.3);
  });
  test('compteur sur alimentation permanente : pas d’ambiguïté après la coupure', () => {
    const s = simulation(10);
    s.definirZero();
    s.reglages.compteurPermanent = true;
    s.basculerAlimentation(false);
    s.definirCible(-620); s.avancer(2500);
    s.basculerAlimentation(true); s.avancer(50);
    assert.equal(s.cpu.toursInitialises, true);
    proche(s.cpu.total, -620, 0.3);
  });
  test('lecture trop lente : à 250 ms le compteur manque des tours, à 1 ms et 100 ms non', () => {
    for (const [periode, fautif] of [[1, false], [100, false], [250, true]]) {
      const s = simulation(12);
      s.reglages.periodeAcquisition = periode;
      s.definirZero();
      s.rotationRapide(); s.avancer(2500);
      assert.equal(s.erreurTours() !== 0, fautif, `période ${periode} ms, erreur ${s.erreurTours()} tour(s)`);
    }
  });
  test('un bruit modéré (3 mT) fait trembler l’angle sans le rendre invalide', () => {
    const s = simulation(14);
    s.reglages.bruit = 3;
    s.balayage(true);
    for (let i = 0; i < 100; i++) { s.avancer(100); assert.equal(s.cpu.valide, true, `à ${s.t} ms`); }
  });
  test('balayage automatique : franchissements détectés dans les deux sens sans erreur de tour', () => {
    const s = simulation(15);
    s.definirZero();
    s.balayage(true); s.avancer(16000);
    assert.equal(s.erreurTours(), 0);
    const tours = s.evenements.filter((e) => e.type === 'tour');
    assert.ok(tours.some((e) => e.sens === 1) && tours.some((e) => e.sens === -1));
  });
  test('export CSV : en-tête, séparateur « ; », une ligne par tentative, BOM pour Excel', () => {
    const s = simulation();
    s.definirCible(-30); s.avancer(500);
    const csv = s.journalCSV();
    assert.equal(csv.charCodeAt(0), 0xFEFF);
    const lignes = csv.trim().split('\r\n');
    assert.match(lignes[0], /^Horodatage \(ms\);Identifiant;DLC;Octet 0;Octet 1;Octet 2;Octet 3;Angle total/);
    assert.equal(lignes.length - 1, s.can.journal.length);
    const derniere = lignes.at(-1).split(';');
    assert.equal(derniere[1], '0x2A0');
    assert.equal(derniere[2], '4');
    assert.match(derniere[7], /^-?\d+,\d$/);
    assert.match(derniere[12], /^0x[0-9A-F]{4}$/);
  });
});

describe('Module 06 — quiz', () => {
  test('chaque générateur produit quatre réponses distinctes, dont la bonne', () => {
    N.GENERATEURS.forEach((gen, i) => {
      const r = N.generateur(i + 1);
      let distinctes = 0;
      for (let k = 0; k < 200; k++) {
        const q = gen(r);
        assert.ok(q.enonce && q.explication && q.theme, `générateur ${i}`);
        if (new Set([q.bonne, ...q.fausses]).size === 4) distinctes++;
      }
      assert.ok(distinctes >= 190, `générateur ${i} : ${distinctes}/200 séries de réponses distinctes`);
    });
  });
  test('une série = 5 questions valides, au plus deux par thème', () => {
    for (let g = 1; g <= 300; g++) {
      const q = N.genererQuiz(g);
      assert.equal(q.length, 5, `graine ${g}`);
      const themes = {};
      for (const x of q) {
        assert.equal(new Set(x.options).size, 4);
        assert.ok(x.bonne >= 0 && x.bonne < 4);
        themes[x.theme] = (themes[x.theme] || 0) + 1;
      }
      assert.ok(Object.values(themes).every((n) => n <= 2), JSON.stringify(themes));
    }
  });
  test('les réponses calculées sont justes', () => {
    const r = N.generateur(99);
    for (let k = 0; k < 100; k++) {
      const q = N.GENERATEURS[0](r);                       // atan2
      const [bx, by] = q.enonce.match(/−?\d+,\d/g).map((s) => +s.replace('−', '-').replace(',', '.'));
      assert.equal(q.bonne, `${N.nombre(N.ramener360(Math.atan2(by, bx) * 180 / Math.PI), 0)}°`);
      const a = N.GENERATEURS[5](r);                       // arbitrage
      const ids = a.enonce.match(/0x[0-9A-F]{3}/g).map((x) => parseInt(x, 16));
      assert.equal(a.bonne, `La trame ${N.hex(Math.min(...ids), 3)}`);
    }
  });
});
