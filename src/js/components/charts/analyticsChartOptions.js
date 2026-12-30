import { formatMoney } from "../BudgetCalendar/budgetFormat";
import {
  METRICS,
  bucketLabel,
  isTemporal,
} from "../../utils/analyticsExplorer";
import { paletteColor, paletteIndexOf } from "../../utils/categoryPalette";

/** Au-delà, un zoom/défilement est proposé sur les séries temporelles. */
export const ZOOM_THRESHOLD = 31;

const metricLabel = (metric) =>
  METRICS.find((option) => option.value === metric).label;

const compact = new Intl.NumberFormat("fr-FR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const metricColor = (metric, tokens) =>
  metric === "income"
    ? tokens.income
    : metric === "net"
    ? tokens.forecast
    : tokens.expense;

const kindColor = (key, tokens) =>
  key === "ENTREE"
    ? tokens.income
    : key === "DEPENSE"
    ? tokens.expense
    : undefined;

/**
 * Couleurs des seaux ou séries, dans l'ordre : catégorie (couleur propre,
 * sinon palette au rang de la catégorie comme sur l'accueil, #172), sens, ou
 * palette du thème par position. Sans rangs chargés, les catégories sans
 * couleur suivent leur ordre d'affichage.
 */
const colorsOf = (items, dimension, tokens, ranks) => {
  let unranked = 0;
  return items.map((item, index) => {
    if (dimension === "kind")
      return kindColor(item.key, tokens) ?? paletteColor(index, tokens);
    if (dimension !== "category") return paletteColor(index, tokens);
    return (
      item.color ??
      paletteColor(
        ranks ? paletteIndexOf(ranks, Number(item.key)) : unranked++,
        tokens
      )
    );
  });
};

const valueOf = (totals, metric) => Number(totals[metric]);

const baseOption = (tokens, currency, trigger) => ({
  // Libellé français du conteneur et tableau des valeurs font foi.
  aria: { enabled: false },
  animation: !tokens.reducedMotion,
  animationDuration: 300,
  textStyle: { color: tokens.text, fontFamily: tokens.font || undefined },
  tooltip: {
    trigger,
    valueFormatter: (value) => formatMoney(String(value), currency),
    backgroundColor: tokens.surface,
    borderColor: tokens.grid,
    textStyle: { color: tokens.text },
  },
});

const legend = (tokens, position) => ({
  type: "scroll",
  selectedMode: false,
  textStyle: { color: tokens.text },
  ...position,
});

/**
 * Parts non nulles d'un graphique en secteurs, avec leur couleur et leur part
 * calculée en centimes. Le tableau des valeurs sert de légende.
 */
export const pieSlices = (data, metric, tokens, ranks = null) => {
  const rows = data.buckets.filter((bucket) => valueOf(bucket, metric) !== 0);
  const colors = colorsOf(rows, data.groupBy, tokens, ranks);
  const totalCents = rows.reduce(
    (sum, bucket) => sum + Math.round(valueOf(bucket, metric) * 100),
    0
  );
  return rows.map((bucket, index) => ({
    key: bucket.key,
    ...(bucket.icon ? { icon: bucket.icon } : {}),
    ...(bucket.emoji ? { emoji: bucket.emoji } : {}),
    name: bucketLabel(bucket, data.groupBy),
    value: valueOf(bucket, metric),
    color: colors[index],
    share:
      totalCents > 0
        ? Math.round(valueOf(bucket, metric) * 100) / totalCents
        : 0,
  }));
};

const percent = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  maximumFractionDigits: 1,
});

const labelInk = (color) => {
  if (!/^#[a-f\d]{6}$/i.test(color)) return "#fff";
  const [red, green, blue] = color
    .slice(1)
    .match(/../g)
    .map((hex) => {
      const channel = parseInt(hex, 16) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722 > 0.179
    ? "#111"
    : "#fff";
};

const compositionData = (slices, pack) =>
  slices.map((slice) => {
    const definition = pack?.get(slice.icon);
    const color = labelInk(slice.color);
    const icon =
      definition && !slice.emoji
        ? (() => {
            const [width, height, path] = definition;
            return `data:image/svg+xml,${encodeURIComponent(
              `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><path fill="${color}" d="${path}"/></svg>`
            )}`;
          })()
        : null;
    return {
      ...slice,
      itemStyle: { color: slice.color },
      label: {
        color,
        rich: icon
          ? {
              mark: { width: 14, height: 14, backgroundColor: { image: icon } },
            }
          : undefined,
      },
      mark: slice.emoji || (icon ? "{mark| }" : ""),
    };
  });

const compositionLabel = ({ data }, mosaic = false) => {
  const { share, mark, name } = data ?? {};
  // ECharts can request a label for its virtual treemap root.
  if (!Number.isFinite(share) || share < 0.035) return "";
  const short = [mark, percent.format(share)].filter(Boolean).join(" ");
  if (
    typeof name !== "string" ||
    !name ||
    share < 0.15 ||
    (!mosaic && name.length > 18)
  )
    return short;
  return `${short}\n${name.replace(/[{}]/g, "")}`;
};

const pieOption = (data, metric, tokens, ranks, pack, ring) => ({
  ...baseOption(tokens, data.currency, "item"),
  series: [
    {
      type: "pie",
      radius: ring ? ["38%", "76%"] : "76%",
      center: ["50%", "50%"],
      label: { show: true, position: "inside", formatter: compositionLabel },
      labelLayout: { hideOverlap: true },
      tooltip: { triggerOn: "click" },
      data: compositionData(pieSlices(data, metric, tokens, ranks), pack),
    },
  ],
});

const mosaicOption = (data, metric, tokens, ranks, pack) => ({
  ...baseOption(tokens, data.currency, "item"),
  series: [
    {
      type: "treemap",
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      itemStyle: { borderWidth: 3, borderColor: tokens.surface },
      label: {
        show: true,
        formatter: (item) => compositionLabel(item, true),
        overflow: "truncate",
      },
      data: compositionData(pieSlices(data, metric, tokens, ranks), pack),
    },
  ],
});

const seriesOf = (data, metric, chart, tokens, ranks) => {
  if (data.splitBy === null) {
    // Une barre par catégorie, dans sa couleur ; le solde garde son signe.
    const perCategory = data.groupBy === "category" && metric !== "net";
    const barColors = perCategory
      ? colorsOf(data.buckets, "category", tokens, ranks)
      : null;
    return [
      {
        name: metricLabel(metric),
        type: chart === "bar" ? "bar" : "line",
        ...(chart === "area" ? { areaStyle: { opacity: 0.25 } } : {}),
        itemStyle: { color: metricColor(metric, tokens), borderRadius: 6 },
        lineStyle: { color: metricColor(metric, tokens), cap: "round" },
        smooth: 0.2,
        smoothMonotone: "x",
        data: data.buckets.map((bucket, index) => ({
          value: valueOf(bucket, metric),
          key: bucket.key,
          ...(barColors ? { itemStyle: { color: barColors[index] } } : {}),
          // Solde : négatif en couleur de dépense, positif en couleur d'entrée.
          ...(metric === "net" && chart === "bar"
            ? {
                itemStyle: {
                  color:
                    valueOf(bucket, metric) < 0
                      ? tokens.expense
                      : tokens.income,
                },
              }
            : {}),
        })),
      },
    ];
  }
  const keys = data.buckets[0]?.series ?? [];
  const colors = colorsOf(keys, data.splitBy, tokens, ranks);
  return keys.map((serie, index) => {
    const color = colors[index];
    return {
      name: bucketLabel(serie, data.splitBy),
      type: chart === "stacked" ? "bar" : "line",
      ...(chart === "line" ? {} : { stack: "total" }),
      ...(chart === "area" ? { areaStyle: { opacity: 0.35 } } : {}),
      ...(color
        ? {
            itemStyle: { color, borderRadius: 6 },
            lineStyle: { color, cap: "round" },
          }
        : {}),
      smooth: 0.2,
      smoothMonotone: "x",
      data: data.buckets.map((bucket) => valueOf(bucket.series[index], metric)),
    };
  });
};

/**
 * Option ECharts de l'explorateur. Les catégories et types sont en barres
 * horizontales ou en secteurs; le temps en barres, barres empilées, lignes ou
 * aires, avec zoom au-delà de 31 points.
 */
export const analyticsChartOption = (
  data,
  { metric, chart },
  tokens,
  ranks = null,
  pack = null
) => {
  if (chart === "pie" || chart === "donut")
    return pieOption(data, metric, tokens, ranks, pack, chart === "donut");
  if (chart === "mosaic")
    return mosaicOption(data, metric, tokens, ranks, pack);
  const labels = data.buckets.map((bucket) =>
    bucketLabel(bucket, data.groupBy)
  );
  const temporal = isTemporal(data.groupBy);
  const zoom = temporal && data.buckets.length > ZOOM_THRESHOLD;
  const valueAxis = {
    type: "value",
    axisLabel: {
      color: tokens.muted,
      formatter: (value) => compact.format(value),
    },
    splitLine: { show: false },
  };
  const categoryAxis = {
    type: "category",
    data: labels,
    axisLabel: { color: tokens.text },
    axisLine: { lineStyle: { color: tokens.grid } },
    ...(temporal ? {} : { inverse: true }),
  };
  const split = data.splitBy !== null;
  return {
    ...baseOption(tokens, data.currency, "axis"),
    ...(split ? { legend: legend(tokens, { top: 0 }) } : {}),
    grid: {
      left: 8,
      right: 16,
      top: split ? 36 : 12,
      bottom: zoom ? 56 : 8,
      // Équivalent ECharts 6 de `containLabel` (#154).
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    xAxis: temporal ? categoryAxis : valueAxis,
    yAxis: temporal ? valueAxis : categoryAxis,
    ...(zoom
      ? {
          dataZoom: [
            {
              type: "inside",
              // La molette fait défiler la page; Ctrl + molette zoome.
              zoomOnMouseWheel: "ctrl",
              moveOnMouseWheel: false,
              startValue: data.buckets.length - ZOOM_THRESHOLD,
            },
            {
              type: "slider",
              bottom: 8,
              startValue: data.buckets.length - ZOOM_THRESHOLD,
            },
          ],
        }
      : {}),
    series: seriesOf(data, metric, chart, tokens, ranks),
  };
};
