# Guide de démonstration pour la soutenance

Un déroulé d’environ dix minutes, module par module, avec ce qu’il faut faire et ce qu’il faut dire. Les valeurs entre parenthèses sont celles que le simulateur affiche.

## Avant de commencer

- Sous Windows, lancer **`Simulateur-direction-…-windows.exe`** (quelques secondes au premier lancement) ; sinon ouvrir `simulateur_angle_direction.html` dans Chrome ou Edge. Aucune connexion n’est nécessaire.
- Plein écran : **F11** dans l’application (ou **F** dans les deux cas). Si la salle est grande : **Ctrl +** dans l’application, ou touche **?** puis *Taille du texte : Grande*.
- Faire un essai sur l’ordinateur de la salle avant la soutenance (premier lancement, message de Windows éventuel, projecteur).
- Une télécommande de présentation fonctionne : **Page ↓ / Page ↑** changent de module.
- Pour repartir de zéro à tout moment : recharger la page (F5).

## 1. Accueil — 30 s

- Lire la **question d’analyse**.
- Tourner le volant (souris, molette ou flèches) : la rangée *Volant → Aimant → Effet Hall → atan2 → Code → ECU → CAN* suit en direct.
- *« Nous allons suivre cette chaîne de bout en bout, puis voir ses limites sur plusieurs tours. »*

## 2. Module 01 — Principe du capteur — 2 min

1. Glisser l’aimant (ou le curseur 0–360°). Montrer les éléments **H1 à H4** qui s’allument et les composantes **Bx** (turquoise) et **By** (orange).
2. *« L’aimant tourne avec la colonne. Les éléments Hall mesurent Bx = B·cos θ et By = B·sin θ. atan2(By, Bx) donne l’angle sur 360°, dès la mise sous tension, sans référence de départ. »*
3. Courbes du bas : Bx et By sont un cosinus et un sinus ; |B| reste constant.
4. Imperfections :
   - **Offset 4 mT** → erreur d’environ ±5,7°, qui revient une fois par tour (asin(4/40)).
   - **Excentricité 0,5 mm** → erreur d’environ ±3°, l’amplitude |B| varie sur le tour. Au-delà d’environ 0,6 mm, l’amplitude sort de la tolérance : l’ECU déclare l’angle invalide (message orange sous les réglages).
   - **Bruit 2 mT** → l’angle tremble d’environ ±2° (bande orange à 3σ).
5. Remettre à zéro (*Réinitialiser*).

## 3. Module 02 — Nature des données — 1 min 30

1. Basculer **12 bits / 14 bits** : 4 096 ou 16 384 pas par tour, 0,088° ou 0,022° par pas. Montrer l’escalier de quantification.
2. *« L’aimant est monté avec un angle quelconque (15° ici) : volant droit, le capteur ne lit pas 0. »* Centrer le volant (**C**), puis **Définir le zéro** : l’angle signé passe à 0.
3. Tourner : l’angle signé reste dans [−180° ; +180°[.
4. Indicateur de validité : six contrôles (auto-test, amplitude, mode commun, CRC I²C, vitesse plausible, tour connu).

## 4. Module 03 — Chaîne ECU — 2 min

Cliquer les blocs dans l’ordre :

1. **Entrée** : *Injecter une surtension* → +40 V en entrée, à peine quelques dixièmes de volt au-dessus de 5 V après la diode TVS et le filtre RC.
2. **Acquisition I²C** : adresse 0x36, registre 0x0B, état, angle sur deux octets, CRC-8 ; chronogramme SCL/SDA.
3. **Traitement CPU** : les cinq étapes du calcul avec les valeurs du moment.
4. **Contrôleur CAN** : ID 0x2A0, DLC 4, octets d’angle, validité, compteur, CRC-15 ; choisir *ESP · 0x1F4* pour montrer l’**arbitrage** (0x1F4 gagne au bit ID9 : le plus petit identifiant est prioritaire).
5. **Transceiver** : chronogramme TX, CAN_H, CAN_L, tension différentielle, RX ; bits de bourrage en orange ; survol d’un bit pour le détail.

## 5. Module 04 — Limites sur plusieurs tours — 2 min

1. *Balayage auto* : le compteur **n** change à chaque franchissement ; sur la courbe, l’angle mesuré (orange) fait des dents de scie, l’angle total (turquoise) suit l’angle réel.
2. **Couper l’alimentation**, tourner le volant d’un tour et demi, **rétablir** : *« Le compteur était en mémoire vive : l’ECU suppose n = 0, mais le même angle mesuré correspond à plusieurs positions du volant. »* La règle montre les positions candidates (quatre ou cinq selon l’angle).
3. **Retrouver le tour par le vernier** : *« Les pignons de 20 et 21 dents tournent à des vitesses légèrement différentes : leur écart d’angle vaut θ/7, unique sur 7 tours. »*
4. Lecture **250 ms** puis *Rotation rapide* : le compteur se trompe de tours **sans qu’aucun contrôle ne le voie** (375° entre deux lectures, plus de 180°). Revenir à **1 ms**.
5. Onglet *Second capteur* : compteur sur alimentation permanente ; refaire la coupure, plus d’ambiguïté.

## 6. Module 05 — Mode diagnostic — 1 min 30

1. **Perte d’un élément Hall** → angle invalide, DTC **C0460-1C**, assistance **coupée** (état sûr).
2. *Tout réparer* : retour à la normale, le DTC reste **mémorisé**. *Effacer les DTC*.
3. **Bus CAN coupé** → plus d’acquittement, compteur d’erreurs bloqué à 128 (erreur passive), DTC **U0126-00** côté ESP, assistance **dégradée**.
4. **Erreur CRC** : le compteur d’erreurs monte jusqu’au **bus off**, l’ECU se tait puis reprend.

## 7. Synthèse — 30 s

Lire l’encadré, puis la phrase de conclusion.

## Questions possibles du jury

**Pourquoi atan2 et pas arctan ?** arctan(By/Bx) ne donne qu’un angle entre −90° et +90° : deux directions opposées ont le même rapport. atan2 utilise le signe de Bx et de By et couvre les 360°.

**Pourquoi l’angle ne dépend-il pas de la force de l’aimant ?** Seul le rapport By/Bx compte : si le champ faiblit (température, entrefer), les deux composantes baissent ensemble.

**À quoi servent quatre éléments au lieu de deux ?** Les différences H1 − H3 et H2 − H4 doublent le signal utile et annulent ce qui est commun aux deux éléments d’une paire (dérive, champ parasite uniforme). La somme d’une paire sert de contrôle (mode commun).

**Quelle résolution ?** 12 bits : 360/4 096 = 0,088° ; 14 bits : 0,022°. L’erreur de quantification reste inférieure à un demi-pas.

**Pourquoi un CRC sur la liaison I²C ?** Une perturbation peut inverser un bit : le CRC-8 la détecte, la lecture est rejetée et la valeur précédente est gardée. Si cela se répète, l’angle est déclaré invalide.

**Comment marche l’arbitrage CAN ?** Les émetteurs envoient leur identifiant bit à bit en relisant le bus. Un 0 (dominant) écrase un 1 (récessif) : celui qui envoie 1 et lit 0 se retire. Le plus petit identifiant gagne, sans perte de temps pour lui.

**Que contient la trame 0x2A0 ?** Octets 0–1 : angle total sur 16 bits signés à 0,1 °/bit (0x7FFF si invalide) ; octet 2 : validité (bit 0 angle valide, bit 1 zéro défini, bit 2 tour connu) ; octet 3 : compteur de message, qui permet au récepteur de voir une trame figée ou perdue.

**Pourquoi le compteur de tours peut-il se tromper ?** Il est en mémoire vive (perdu à la coupure) et il ne détecte le passage de tour que si le volant tourne de moins de 180° entre deux lectures.

**Comment le vernier donne-t-il le tour ?** Roue de 60 dents, pignons de 20 et 21 dents : φ1 = −3θ et φ2 = −(20/7)θ, donc φ2 − φ1 = θ/7. Cet écart ne se répète qu’après 7 tours (2 520°), plus que la course du volant (±2,5 tours). Le pignon 1 affine ensuite la valeur.

**Différence entre DTC actif et mémorisé ?** Actif : le défaut est présent. Mémorisé : il a été confirmé puis a disparu ; il reste en mémoire pour l’atelier jusqu’à l’effacement.

**Les limites du simulateur ?** Modèle dipolaire simplifié, valeurs indicatives, codes défaut et règles de réaction simplifiés pour la démonstration (voir `docs/MODELE.md`).
