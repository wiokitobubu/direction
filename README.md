# Simulateur d’angle de direction

**Groupe 6 · Châssis · Second projet — ECU de direction assistée**

Simulateur pédagogique interactif de la chaîne de mesure de l’angle de direction, **du capteur à effet Hall jusqu’à la trame CAN**. On tourne un volant virtuel et chaque étape se met à jour en direct : champ magnétique, angle calculé, code numérique, traitement dans l’ECU, trame sur le bus, compteur de tours, diagnostic.

> **Question d’analyse** — Comment le capteur fournit-il un angle absolu, et quelles limites apparaissent sur plusieurs tours ?

![Accueil du simulateur](docs/images/accueil.png)

## Utilisation

Deux façons, au choix, depuis la page [*Releases*](../../releases/latest) du dépôt :

**Application Windows** — téléchargez **`Simulateur-direction-…-windows.exe`** et double-cliquez. Le simulateur s’ouvre dans sa propre fenêtre, en plein écran du bureau. Rien à installer ; le premier lancement prend quelques secondes.
Comme le programme n’est pas signé, Windows peut afficher « Windows a protégé votre ordinateur » : cliquez sur *Informations complémentaires*, puis *Exécuter quand même*.

**Navigateur (tous systèmes)** — téléchargez **`simulateur_angle_direction.html`** et double-cliquez : il s’ouvre dans Chrome, Edge, Firefox ou Safari. Tout tient dans ce fichier unique (HTML, CSS et JavaScript, sans dépendance externe) ; il fonctionne sur ordinateur, tablette et téléphone.

Aucune connexion n’est nécessaire dans les deux cas. Les captures PNG et les exports CSV vont dans le dossier *Téléchargements*.

Pour la soutenance : **F** (ou **F11** dans l’application) pour le plein écran, **?** pour l’aide, et le [guide de démonstration](docs/GUIDE_SOUTENANCE.md) pas à pas. Dans l’application Windows, **Ctrl +** / **Ctrl −** / **Ctrl 0** règlent la taille de l’affichage et **F5** remet la simulation à zéro.

## Les modules

| | Module | Ce qu’on y voit |
|---|---|---|
| 01 | **Principe du capteur** | Aimant tournant vu de dessus (glisser-déposer ou curseur 0–360°), quatre éléments Hall à 90°, Bx et By en direct, θ = atan2(By, Bx), lignes de champ animées. Réglages de bruit, d’offset et d’excentricité avec l’erreur d’angle sur tout le tour. |
| 02 | **Nature des données** | Code sur 12 ou 14 bits (bits, hexadécimal, quantification), bouton « Définir le zéro », angle signé dans [−180° ; +180°[, indicateur de validité et détail des contrôles de cohérence. |
| 03 | **Chaîne ECU** | Cinq blocs animés et cliquables : entrée et protections (surtension écrêtée et filtrée), lecture I²C (trame et chronogramme SCL/SDA), traitement CPU, contrôleur CAN (ID 0x2A0, DLC 4, CRC-15, bourrage, arbitrage, compteur d’erreurs), transceiver (chronogramme TX, CAN_H, CAN_L, tension différentielle, RX). |
| 04 | **Limites sur plusieurs tours** | Compteur de tours logiciel, angle total = θs + 360 × n, comparaison angle mesuré / angle réel, coupure d’alimentation et ambiguïté de tour, lecture trop lente, solutions : vernier (pignons 20 et 21 dents) et second capteur. |
| 05 | **Mode diagnostic ECU** | Injection de pannes (élément Hall perdu, aimant désaligné, bruit I²C, erreur CRC, bus CAN coupé), codes défaut simulés, réaction de la direction assistée (normale, dégradée, coupée), chronologie. |
| 06 | **Quiz** | Cinq questions générées à chaque série (certaines calculées), corrections expliquées, score. |
| ✦ | **Synthèse** | La réponse à la question d’analyse, dans un encadré. |

Exports : **capture PNG** de chaque module (bouton PNG ou touche P, image 1920 × 1080 avec les valeurs du moment) et **CSV des trames CAN** simulées (séparateur « ; », ouvrable directement dans Excel).

| Module 01 — capteur | Module 03 — chaîne ECU |
|---|---|
| ![Module 01](docs/images/module-01-capteur.png) | ![Module 03](docs/images/module-03-chaine.png) |
| **Module 04 — après une coupure d’alimentation** | **Module 05 — élément Hall perdu** |
| ![Module 04](docs/images/module-04-multi-tours.png) | ![Module 05](docs/images/module-05-diagnostic.png) |

## Raccourcis clavier

| Touche | Action |
|---|---|
| ← → | Tourner le volant de 5° (Maj : 45°) |
| C · B | Centrer le volant · balayage automatique |
| Z | Définir le zéro |
| Page ↓ / Page ↑ | Module suivant / précédent (compatible télécommande de présentation) |
| 0 à 7 | Accueil, modules 01 à 06, synthèse |
| P · F · ? | Capture PNG · plein écran · aide (et taille du texte) |

Angle positif = rotation à gauche (sens trigonométrique, convention ISO 8855).

## Correspondance avec le cahier des charges

| Exigence | Où |
|---|---|
| Aimant piloté par curseur ou glisser-déposer, ≥ 4 éléments Hall à 90°, Bx/By en temps réel | Module 01 |
| θ = atan2(By, Bx), champ tournant, bruit, offset, désalignement et erreur d’angle | Module 01 (courbes sur un tour) |
| Code 12 ou 14 bits, définition du zéro, angle signé, indicateur de validité | Module 02 |
| Cinq blocs animés, cliquables, reliés par des flèches, signal qui circule | Module 03 |
| Surtension filtrée, trame I²C, zéro + cohérence, ID/DLC/CRC/arbitrage, CAN_H/CAN_L | Module 03, blocs 1 à 5 |
| Compteur de tours (359° → 0°), coupure d’alimentation, ambiguïté, vernier ou second capteur, mesuré vs réel | Module 04 |
| Injection de pannes, DTC, réaction normale / dégradée / coupée | Module 05 |
| Quiz de 5 questions avec score | Module 06 |
| Export PNG de chaque module, export CSV des trames CAN | Barre du haut et bouton PNG de chaque module |
| Trame ID 0x2A0, DLC 4 : octets 0–1 angle, octet 2 validité, octet 3 compteur | Modules 03 et 05, CSV |
| Fichier unique, hors ligne, français, thème sombre bleu nuit / turquoise / orange, responsive, 60 images/s, unités partout, code commenté par modules | Tout le fichier |
| Question d’analyse et réponse dans un encadré | Synthèse |

Tous les critères d’acceptation (§ 5) sont vérifiés par des tests automatiques (voir plus bas).

## Le modèle en bref

- **Capteur** : aimant diamétral assimilé à un dipôle à 2,5 mm au-dessus de la puce ; quatre éléments Hall sur un cercle de 0,25 mm ; champ nominal 40 mT. Bx = (H1 − H3)/2, By = (H2 − H4)/2, θ = atan2(By, Bx).
- **Données** : N = round(θ / 360 × 2ⁿ) ; θs = θ − θ0 ramené dans [−180° ; +180°[ ; θ_total = θs + 360 × n.
- **ECU** : lecture I²C toutes les 1 ms (adresse 0x36, registre 0x0B, réponse protégée par un CRC-8) ; trame CAN 0x2A0 toutes les 10 ms à 500 kbit/s, angle sur 16 bits signés à 0,1 °/bit, 0x7FFF quand l’angle est invalide.
- **Multi-tours** : franchissement détecté par un saut de plus de 180° entre deux lectures ; vernier 60 / 20 / 21 dents, unique sur 7 tours.

Le détail (formules, constantes, codes défaut, règles de réaction) est dans [docs/MODELE.md](docs/MODELE.md). Le modèle est **pédagogique et simplifié** : les valeurs sont indicatives et les codes défaut sont simulés.

## Organisation du code

Tout est dans `simulateur_angle_direction.html`, commenté en français et découpé en sections :

1. **Style** — thème (jetons de couleur), mise en page, adaptation aux écrans.
2. **Page** — accueil, modules 01 à 06, synthèse.
3. **Script « noyau »** — modèle physique, données, I²C, CAN, multi-tours, diagnostic, quiz. Il n’utilise pas le navigateur, ce qui permet de le tester seul.
4. **Script « interface »** — dessin des vues (canvas), interactions, exports, navigation, boucle d’animation (simulation à pas fixe de 1 ms, affichage à 60 images/s).

```
simulateur_angle_direction.html   le livrable (fichier unique)
bureau/                           application Windows : fenêtre Electron autour du même fichier
docs/                             cahier des charges, guide de soutenance, modèle, captures
tests/                            tests du noyau, dans Chrome et de l’application
outils/                           captures de docs/images, icône de l’application
```

L’application Windows (`bureau/main.js`) ne contient aucune logique du simulateur : elle ouvre le fichier HTML, inchangé, dans une fenêtre, enregistre les exports dans *Téléchargements* et ajoute les raccourcis F11, Ctrl + / − / 0 et F5. Elle est construite par GitHub sur une machine Windows (`cd bureau && npm ci && npm run construire`).

## Tests

Il faut [Node.js](https://nodejs.org) 20 ou plus et Google Chrome.

```
npm ci
npm test
```

- `tests/noyau.test.mjs` — 48 tests du noyau : physique du capteur, quantification, CRC-8 et CRC-15 (valeurs de contrôle normalisées), bourrage de bits, codage de la trame, arbitrage, vernier, compteur de tours, pannes et DTC, coupure d’alimentation, export CSV, quiz.
- `tests/navigateur.test.mjs` — 20 tests dans Chrome : structure de la page, critères d’acceptation du cahier des charges, exports PNG et CSV, quiz, fonctionnement hors ligne (aucune requête réseau), affichage sur ordinateur, tablette et téléphone, fluidité.
- `tests/application.test.mjs` — 5 tests de l’application de bureau dans une vraie fenêtre : ouverture, modules, exports enregistrés sur le disque, plein écran F11, zoom, aucune navigation vers l’extérieur. Ils s’exécutent sur l’exécutable Windows construit (`APPLICATION_EXE=…`) ou depuis les sources (`APPLICATION_DOSSIER=bureau`, après `cd bureau && npm ci`).

Les tests tournent aussi automatiquement sur GitHub à chaque envoi (onglet *Actions*) : sur Linux pour le noyau et Chrome, puis sur Windows, où l’exécutable est construit, testé dans une fenêtre et lancé en mode autotest (`--autotest=resultat.json`).

## Publier une nouvelle version

Mettre le numéro à jour (constante `VERSION` du fichier HTML, `package.json` et `bureau/package.json`), créer un tag `vX.Y.Z` et l’envoyer (`git tag v1.1.1 && git push origin v1.1.1`) : si tous les tests passent, GitHub publie une *Release* avec l’application Windows, le fichier HTML et le cahier des charges.
