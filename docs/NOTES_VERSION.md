## Simulateur d’angle de direction — Groupe 6 · Châssis

Simulateur pédagogique de la chaîne de mesure de l’angle de direction, du capteur à effet Hall jusqu’à la trame CAN.

**Pour l’utiliser :** téléchargez `simulateur_angle_direction.html` ci-dessous et ouvrez-le dans un navigateur (Chrome, Edge, Firefox, Safari). Rien à installer, aucune connexion nécessaire.

- **01 Capteur** : aimant tournant, quatre éléments Hall, Bx/By, atan2, bruit, offset, excentricité.
- **02 Données** : code 12 ou 14 bits, définition du zéro, angle signé, indicateur de validité.
- **03 Chaîne ECU** : protections, lecture I²C, traitement, contrôleur et transceiver CAN (chronogrammes, CRC, arbitrage).
- **04 Multi-tours** : compteur de tours, coupure d’alimentation et ambiguïté, vernier, second capteur.
- **05 Diagnostic** : injection de pannes, codes défaut, réaction de la direction assistée.
- **06 Quiz** et **synthèse** : cinq questions générées, réponse à la question d’analyse.
- Exports PNG de chaque module et CSV des trames CAN.

Le cahier des charges est joint (`cahier_des_charges.pdf`). Guide de démonstration : `docs/GUIDE_SOUTENANCE.md` dans le dépôt.
