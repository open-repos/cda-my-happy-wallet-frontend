# Accueil Web : reste à vivre

La route authentifiée `/home` affiche le reste à vivre du mois civil courant
(horloge `Europe/Paris`, comme le backend) et remplace l'ancien calcul local
fondé sur les seules charges et revenus fixes. Sans charge ni revenu fixe,
l'accueil affiche l'invitation à les saisir ainsi que la carte des dépenses.

## Données consommées

- `GET /v1/budget-periods/{mois}/summary?currency=EUR` : montant principal.
- `GET /v1/analytics/operations?groupBy=category&kind=DEPENSE&currency=EUR`
  avec les dates du mois et `categoryLevel=parent`. Le sélecteur conserve
  les dates et le type de graphique et demande `categoryLevel=subcategory`
  avec `parentCategoryId` pour ouvrir un détail.
- `GET /v1/operation-categories` fournit les noms, parents, couleurs, icônes
  et emojis des catégories.
- `GET /v1/goals` : toutes les pages d'objectifs, en euros.

Chaque bloc a son propre état chargement, erreur avec `Réessayer`, vide et
succès : un échec des objectifs n'empêche pas d'afficher le reste à vivre.

## Montant selon la période

L'actualisé reprend le reste prévisionnel fourni par le résumé lorsqu'il existe,
et le reste réel pour un mois clôturé. Le théorique reprend le socle `base`
(revenus fixes moins charges fixes). Les seuls calculs de présentation sont les
proratas Jour et Semaine, en centimes entiers ; aucune opération ni règle de
budget n'est recalculée dans le navigateur.

| Période | Actualisé                                                             | Théorique                       |
| ------- | --------------------------------------------------------------------- | ------------------------------- |
| Mois    | `forecastRemaining`, ou `realRemaining` sans prévision                | `base`                          |
| Semaine | disponible prudent/jour × min(7, jours restants du mois)              | part de `base` × la même borne  |
| Jour    | disponible prudent/jour (jour courant inclus dans les jours restants) | `base` ÷ jours du mois, tronqué |

La part quotidienne du socle suit la règle serveur de `dailyRemaining` :
`base ÷ jours du mois` tronqué au centime (vers zéro). L'onglet Mois relie le
reste réel détaillé au montant actualisé affiché ; un écart nul s'écrit « Égal
à votre part théorique ».

Sans prévisionnel (`forecast: null`), le disponible réel par jour sert de
base et l'explication le dit. Un montant négatif est conservé et expliqué
comme l'effort nécessaire pour finir le mois à l'équilibre. Sans jour
restant, aucun montant n'est affiché.

La barre est accompagnée de sa comparaison textuelle. L'encadré « Ce mois-ci »
garde l'actualisé et le théorique côte à côte. « Voir le détail du calcul »
ouvre une cascade composée uniquement des champs serveur : socle, opérations
réelles, rapprochement d'enveloppes, report, prévus, objectifs, réserve
d'enveloppes et total actualisé.

## Graphiques

Les graphiques utilisent Apache ECharts `6.1.0` (version exacte), rendu canvas :

- `src/js/components/charts/echarts.js` enregistre les seuls modules utilisés
  (barres, lignes, secteurs, grille, infobulle, légende, rendu canvas).
  Un nouveau type de graphique s'ajoute là, pour garder le bundle maîtrisé.
- `EChart.jsx` est un wrapper React minimal : création, `setOption` sans fusion,
  redimensionnement via `ResizeObserver` et libération au démontage. Le
  paquet `echarts-for-react` n'est pas utilisé (voir la décision ci-dessous).
- `useChartTokens` transmet au canvas les tokens du design system et se met à
  jour au changement de thème clair/sombre; l'animation est coupée si
  `prefers-reduced-motion` est actif.
- Les options sont des fonctions pures (`homeChartOptions.js`) testées sans
  canvas.

Cartes de l'accueil :

- Dépenses : barres horizontales triées avec le montant affiché sur chaque
  barre, ou secteurs (bascule `Barres | Secteurs`) dont la légende, non
  cliquable, donne montant et part en fr-FR. Le conteneur porte un libellé
  accessible français et une liste réservée aux lecteurs d'écran donne chaque
  catégorie, son montant et sa part au niveau affiché. L'aria automatique
  d'ECharts est désactivé. L'emoji précède le nom sur l'axe et dans la légende.
  Une catégorie avec un visuel Font Awesome affiche son icône sur l'axe
  et comme symbole de légende une fois les tracés chargés.
- Objectifs : anneau d'atteinte globale (épargne plafonnée à la cible de chaque
  objectif, pourcentage arrondi à l'inférieur) avec libellé accessible complet,
  suivi de la liste visible des objectifs.

L'Accueil et [les Analyses](web-analytics-explorer.md) utilisent le même
agrégat serveur. Dans une catégorie détaillée, « Sans sous-catégorie »
regroupe ses dépenses directes.

## Décision : bibliothèque de graphiques

ECharts a été retenu le 11 octobre 2026 pour ses performances canvas, le
changement de type de graphique par simple option, ses imports modulaires,
son accessibilité intégrée et son portage React Native pour le mobile.
`echarts-for-react` est écarté : trois versions non marquées `latest` ont été
publiées en dix minutes le 19 mai 2026; un wrapper interne de quelques lignes
évite cette dépendance. Retour arrière : retirer `echarts` et revenir au
commit précédent de l'accueil.

## Références UX

Nœuds Figma `403:28042`, `403:28081`, `403:28124`, `403:28167`, `403:28210` et
`403:28249`, relus le 11 octobre 2026. Les tokens du design system remplacent
les valeurs des wireframes.
