# Recette Web des sous-catégories

Les captures proviennent de Chromium à 390 × 844 px avec des données
synthétiques. Le test Playwright vérifie la largeur du document et la sélection
au clavier dans l'Accueil. On peut le relancer avec
`npm run test:e2e -- test/e2e/categoryHierarchy.spec.js`.

- [Catégories et aperçu de l'emoji composé](categorie-emoji-390.png)
- [Répartition de Transport sur l'Accueil](accueil-transport-390.png)
- [Répartition de Transport dans les Analyses](analyses-transport-390.png)

Le parcours compare le total de 200 € avec 120 € pour Carburant, 50 € pour
Transports en commun et 30 € sans sous-catégorie. Il vérifie la réouverture
d'une catégorie après enregistrement de l'emoji, le retour à l'ensemble des
catégories et les changements de période et d'indicateur.

La recette sur une PWA installée depuis Firefox sur iPhone reste à réaliser
sur appareil. Avec VoiceOver activé, vérifier le choix du parent et du mode
de visuel, la saisie ou le collage depuis le clavier système, l'aperçu et la
réouverture d'un emoji composé. Vérifier ensuite son affichage lors d'une
conversion d'occurrence et dans les deux niveaux des graphiques, puis tester
le retour à une icône Font Awesome et la suppression du visuel.
