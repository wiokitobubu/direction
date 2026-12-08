# Modèle et choix techniques

Ce document décrit ce que calcule le simulateur. Tout se trouve dans le script « noyau » de `simulateur_angle_direction.html` (section 0 pour les constantes). Le modèle est **pédagogique** : il reproduit les phénomènes et les ordres de grandeur, pas un capteur du commerce en particulier.

## 1. Capteur à effet Hall

**Géométrie.** Aimant diamétral assimilé à un dipôle magnétique placé à 2,5 mm au-dessus de la puce. Quatre éléments Hall H1 à H4 sur un cercle de rayon 0,25 mm, à 0°, 90°, 180° et 270°. Chaque élément mesure la composante radiale du champ à sa position. Le champ du dipôle est calculé exactement :

B = K · (3 (m·r) r − m r²) / r⁵, avec K choisi pour obtenir 40 mT au centre.

Sous l’aimant, le champ va du pôle N vers le pôle S : son orientation est l’angle de l’aimant.

**Mesure différentielle.**

- Bx = (H1 − H3) / 2 et By = (H2 − H4) / 2
- |B| = √(Bx² + By²)
- θ = atan2(By, Bx), ramené dans [0° ; 360°[

**Imperfections réglables.**

| Réglage | Modèle | Effet |
|---|---|---|
| Bruit σ (0 à 6 mT) | bruit gaussien indépendant sur chaque élément | l’angle tremble de σ / (√2 · B) radian |
| Offset (−8 à +8 mT) | ajouté à la voie X (+offset sur H1, −offset sur H3) | erreur d’une période par tour, maximum asin(offset / B) |
| Excentricité (0 à 1 mm) | puce décalée de l’axe de rotation, champ recalculé à chaque élément | erreur périodique et amplitude variable ; au-delà d’environ 0,6 mm, l’amplitude sort de la tolérance et l’angle est déclaré invalide |

**Montage.** L’aimant est monté à 15° de la position « volant droit » : c’est pourquoi l’angle lu n’est pas 0 tant que le zéro n’est pas défini.

## 2. Données

- Code : N = round(θ / 360 × 2ⁿ) modulo 2ⁿ, n = 12 ou 14 bits ; 1 LSB = 360° / 2ⁿ (0,0879° ou 0,0220°).
- Zéro : le bouton mémorise θ0 = θ ; θs = θ − θ0 ramené dans [−180° ; +180°[.
- Angle total : θ_total = θs + 360 × n.

## 3. Chaîne ECU

**Entrée et protections.** Ligne capteur à 5 V, impulsion de surtension de +40 V (double exponentielle, environ 15 µs). Diode TVS : seuil 6,2 V, au-delà la tension ne croît plus que de 3 % de l’excédent. Filtre RC : 1 kΩ, 220 nF (τ = 220 µs). Résultat : environ 5,4 V au maximum après protection.

**Acquisition I²C** (400 kbit/s, toutes les 1 ms). Le microcontrôleur écrit l’adresse 0x36 + W et le registre 0x0B, puis relit (START répété, 0x36 + R) quatre octets :

| Octet | Contenu |
|---|---|
| État | bit 0 amplitude correcte · bit 1 mode commun correct · bit 2 auto-test réussi · bit 3 résolution 14 bits |
| Angle MSB, angle LSB | code N |
| CRC-8 | SAE J1850 (polynôme 0x1D, valeur initiale 0xFF, XOR final 0xFF) sur les trois octets précédents |

Une lecture dont le CRC est faux est rejetée ; la valeur précédente est conservée.

**Traitement CPU.** Code → degrés, retrait du zéro, compteur de tours, contrôles de cohérence, indicateur de validité.

**Trame CAN** (identifiant standard 11 bits, 500 kbit/s, toutes les 10 ms) :

| Champ | Valeur |
|---|---|
| ID | 0x2A0 |
| DLC | 4 |
| Octets 0–1 | angle total, entier signé 16 bits, 0,1 °/bit, octet de poids fort en premier ; 0x7FFF = angle indisponible |
| Octet 2 | bit 0 angle valide · bit 1 zéro défini · bit 2 tour connu |
| Octet 3 | compteur de message (0 à 255) |
| CRC | CRC-15 du CAN (polynôme 0x4599) sur SOF → données |

Le flux affiché sur le chronogramme est la vraie trame : bits de bourrage après cinq bits identiques, délimiteurs, ACK (l’émetteur laisse le bit récessif, l’ESP impose un 0), fin de trame, intertrame.

**Erreurs CAN.** Compteur d’erreurs d’émission (TEC) : +8 par erreur, −1 par trame réussie ; erreur passive à 128 ; bus off au-delà de 255, puis reprise après 200 ms (stratégie logicielle simulée). Règle du CAN : un nœud passif qui ne reçoit pas d’acquittement n’incrémente plus son TEC (cas du bus coupé). La simulation limite à quatre tentatives d’émission par période de 10 ms.

**Arbitrage.** Comparaison bit à bit des identifiants en ET câblé : le premier bit où un émetteur envoie 1 et lit 0 le fait perdre. Identifiants proposés : ESP 0x1F4 et freinage 0x29F (prioritaires), combiné 0x3C0 (moins prioritaire).

## 4. Plusieurs tours

**Volant.** Butées à ±900° (±2,5 tours), vitesse maximale 1 500 °/s, accélération limitée.

**Compteur.** À chaque lecture, si θs saute de plus de 180° (par exemple +179° → −179°), n augmente ou diminue d’un tour. Avec le zéro à 0°, ce saut correspond au passage 359° → 0° de l’angle lu.

**Limites démontrées.**

- Coupure d’alimentation ou perte du compteur : n repart à 0, le tour est inconnu ; les positions candidates θs + 360 k dans la course du volant sont affichées.
- Lecture trop lente : à 1 500 °/s, une lecture toutes les 250 ms laisse passer 375° entre deux lectures : le compteur manque un tour sans que rien ne le signale.

**Vernier.** Roue de colonne de 60 dents, pignons de 20 et 21 dents équipés chacun d’un capteur :
φ1 = −3θ, φ2 = −(20/7)θ, donc φ2 − φ1 = θ/7 (unique sur 7 tours, 2 520°). L’écart donne une estimation grossière, le pignon 1 l’affine : θ = −(φ1 + 360 k) / 3.

**Second capteur.** Option « compteur sur alimentation permanente » : le tour est relu à la remise sous tension.

## 5. Diagnostic

**Anti-rebond.** Chaque contrôle a un compteur entre 0 et 100 : +pas par échec, −1 par succès. Défaut **actif** à 40 et jusqu’au retour à 0 ; **confirmé** (DTC mémorisé) à 100. Les contrôles d’amplitude et de mode commun ne sont pas évalués quand l’auto-test échoue (masquage).

| DTC (simulé) | Contrôle | Pas | Mémorisé par |
|---|---|---|---|
| C0460-1C | auto-test des éléments Hall | 4 / ms | ECU direction |
| C0460-29 | amplitude \|B\| dans [32 ; 48] mT | 4 / ms | ECU direction |
| C0460-62 | mode commun des paires < 15 mT | 4 / ms | ECU direction |
| C0460-08 | CRC-8 de la lecture I²C | 4 / ms | ECU direction |
| C0460-64 | vitesse angulaire < 2 500 °/s (fenêtre de 10 ms) | 4 / ms | ECU direction |
| C0460-54 | tour connu (compteur initialisé) | 100 | ECU direction |
| U0428-00 | trames reçues sans erreur CRC | 25 / 10 ms | ECU ESP |
| U0073-00 | pas de bus off | 25 / 10 ms | ECU direction |
| U0126-00 | trame reçue depuis moins de 50 ms | 25 / 10 ms | ECU ESP |

Format SAE J2012 : C = châssis, U = réseau, puis un octet de type de défaut. Les codes sont **simulés** pour la démonstration.

**Validité.** L’angle est valide si aucun des cinq premiers contrôles n’est actif et si l’ECU est sous tension.

**Réaction de la direction assistée** (règles simplifiées) :

| Situation | Réaction |
|---|---|
| Aucun défaut actif | normale |
| Un défaut sur l’angle, l’I²C, le tour ou le bus CAN | dégradée (voyant orange) |
| Élément Hall défaillant, ou défauts sur deux fonctions différentes, ou ECU hors tension | coupée (voyant rouge) |

**Pannes injectables.** Élément Hall perdu (H1 à 0, circuit ouvert) ; aimant désaligné (excentricité 0,9 mm et entrefer +1 mm) ; bruit I²C (35 % des lectures corrompues, un ou deux bits inversés) ; erreur CRC (25 % des tentatives CAN corrompues) ; bus coupé (plus aucun acquittement).

## 6. Simulation et affichage

La simulation avance par pas fixes de 1 ms ; la boucle d’affichage (requestAnimationFrame, 60 images/s) exécute à chaque image le nombre de pas correspondant au temps écoulé. Le calcul d’une image prend environ 0,1 ms. Les 12 dernières secondes sont gardées (un point toutes les 10 ms) pour les courbes ; les 6 000 dernières tentatives d’émission CAN pour l’export CSV.
