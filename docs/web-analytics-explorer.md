# Explorateur de graphiques Web

La route authentifiée `/analyses`, accessible depuis la barre latérale
(icône FontAwesome `faChartColumn`) et le lien « Explorer » de la carte des
dépenses de l'accueil, affiche l'agrégat
`GET /v1/analytics/operations` (backend `docs/analytics-api.md`) avec Apache
ECharts.

## Choix

| Contrôle              | Valeurs                                                         |
| --------------------- | --------------------------------------------------------------- |
| Indicateur            | Dépenses (`kind=DEPENSE`), Entrées (`kind=ENTREE`), Solde net   |
| Regrouper par         | Jour, Semaine, Mois, Année, Catégorie, Type d'opération         |
| Catégorie à détailler | Toutes les catégories ou une catégorie principale               |
| Ventiler              | Aucune, Par catégorie, Par type (regroupements temporels seuls) |
| Type de graphique     | selon le regroupement, voir ci-dessous                          |
| Période               | Ce mois, 3 ou 12 derniers mois, Année civile, Personnalisée     |

Types proposés :

- temps sans ventilation : barres, lignes, aires ;
- temps ventilé : barres empilées, lignes, aires empilées ;
- catégorie : mosaïque, camembert, anneau et barres horizontales. Les colonnes
  empilées comparent la répartition des sous-catégories entre les catégories ;
- solde net par catégorie ou par type : barres horizontales signées.

Les choix sont dans l'URL (`metric`, `groupBy`, `splitBy`, `chart`,
`period`, `from`, `to`, `parentCategoryId`, `view`). Un lien partagé ou le retour
arrière restaure la vue. Une valeur invalide ou incompatible revient aux
dépenses du mois par catégorie en mosaïque. Les raccourcis couvrent des mois complets et
la date du jour suit l'horloge `Europe/Paris`.

Le sélecteur « Catégorie à détailler », le graphique et le tableau ouvrent
le détail. « Vue globale » ramène à la répartition par catégorie. L’indicateur,
les dates et le type de graphique restent sélectionnés.
L'API agrège les montants par catégorie principale en vue globale et par
sous-catégorie dans le détail, avec « Sans sous-catégorie » pour les opérations
affectées directement au parent. Le graphique et le tableau partagent ces
montants. Une ligne enfant affiche son chemin et son visuel.

Les colonnes utilisent les agrégats de sous-catégories existants. Les demandes
partent par groupes de quatre et sont annulées quand la vue change. Le
graphique n’affiche une composition que si la somme des segments correspond au
total de sa catégorie. La part se lit par catégorie et l’échelle peut
comparer les montants ou les parts à 100 %.

## Bornes et états

Les bornes de l'API (366 jours, 156 semaines, 120 mois, 30 ans, 500 points)
sont vérifiées avant l'appel et expliquées; une ventilation par catégorie
dépend des données et seul le `422 ANALYTICS_RANGE_TOO_LARGE` de l'API la
tranche. La page affiche chargement, période refusée, erreur avec
`Réessayer`, période vide et succès. Seule la dernière requête met à jour
l'affichage.

## Graphique et accessibilité

- Options pures dans `src/js/components/charts/analyticsChartOptions.js` :
  libellés français des seaux, montants en euros dans l'infobulle, couleurs
  des catégories, sens en couleurs d'entrée/dépense, solde coloré selon son
  signe, zoom et défilement (`dataZoom`) au-delà de 31 points temporels, sur
  les 31 derniers par défaut.
- Le conteneur porte un libellé français; l'aria automatique d'ECharts est
  désactivé. Un tableau des valeurs (colonnes par série et total) suit le
  graphique, dans une zone focalisable et défilante au clavier.
- Les modules ECharts ajoutés (`DataZoomInside`, `DataZoomSlider`) restent dans
  le chunk chargé à la demande.

## Références UX

Pas de nœud Figma dédié : la page reprend les cartes de surface, contrôles et
tokens de l'accueil (`403:28042`, `403:28124`) et du moodboard `353:27068`.
