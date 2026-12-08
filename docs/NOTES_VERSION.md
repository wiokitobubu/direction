## Simulateur d’angle de direction — Groupe 6 · Châssis

Simulateur pédagogique de la chaîne de mesure de l’angle de direction, du capteur à effet Hall jusqu’à la trame CAN.

### Télécharger

- **Windows : `Simulateur-direction-…-windows.exe`** — l’application dans sa propre fenêtre. Double-cliquez : rien à installer, aucune connexion nécessaire. Le premier lancement prend quelques secondes.
- **Tous systèmes : `simulateur_angle_direction.html`** — le même simulateur, à ouvrir dans un navigateur (Chrome, Edge, Firefox, Safari).

Au premier lancement de l’application Windows, Windows peut afficher « Windows a protégé votre ordinateur », car le programme n’est pas signé : cliquez sur *Informations complémentaires*, puis sur *Exécuter quand même*.

Dans l’application : **F11** plein écran (Échap pour sortir), **Ctrl +** / **Ctrl −** / **Ctrl 0** taille de l’affichage, **F5** remise à zéro. Les captures PNG et les exports CSV vont dans le dossier *Téléchargements*.

### Contenu

- **01 Capteur** : aimant tournant, quatre éléments Hall, Bx/By, atan2, bruit, offset, excentricité.
- **02 Données** : code 12 ou 14 bits, définition du zéro, angle signé, indicateur de validité.
- **03 Chaîne ECU** : protections, lecture I²C, traitement, contrôleur et transceiver CAN (chronogrammes, CRC, arbitrage).
- **04 Multi-tours** : compteur de tours, coupure d’alimentation et ambiguïté, vernier, second capteur.
- **05 Diagnostic** : injection de pannes, codes défaut, réaction de la direction assistée.
- **06 Quiz** et **synthèse** : cinq questions générées, réponse à la question d’analyse.
- Exports PNG de chaque module et CSV des trames CAN.

Le cahier des charges est joint (`cahier_des_charges.pdf`). Guide de démonstration : `docs/GUIDE_SOUTENANCE.md` dans le dépôt.
