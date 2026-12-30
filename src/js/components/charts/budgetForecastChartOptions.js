import {
  formatCompact,
  formatMoney,
  monthLabel,
} from "../BudgetCalendar/budgetFormat";

export const signedForecastMoney = (value, currency) =>
  (Number(value) > 0 ? "+" : "") + formatMoney(value, currency);

const shortMonth = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  timeZone: "UTC",
});

const monthAxisFormatter = (months) => {
  const labels = new Map(
    months.map(({ month }) => [
      monthLabel(month),
      shortMonth.format(new Date(`${month}-01T00:00:00Z`)),
    ])
  );
  return (label) => labels.get(label) ?? label;
};

export const budgetForecastChartOption = (months, currency, tokens) => ({
  aria: { enabled: false },
  animation: !tokens.reducedMotion,
  textStyle: { color: tokens.text, fontFamily: tokens.font },
  grid: {
    left: 8,
    right: 8,
    top: 28,
    bottom: months.length > 6 ? 48 : 25,
    outerBoundsMode: "same",
    outerBoundsContain: "axisLabel",
  },
  tooltip: {
    trigger: "item",
    triggerOn: "click",
    valueFormatter: (value) => signedForecastMoney(String(value), currency),
    backgroundColor: tokens.surface,
    borderColor: tokens.grid,
    textStyle: { color: tokens.text },
  },
  xAxis: {
    type: "category",
    data: months.map((month) => monthLabel(month.month)),
    axisLabel: {
      color: tokens.text,
      rotate: 0,
      hideOverlap: true,
      formatter: monthAxisFormatter(months),
    },
    axisTick: { alignWithLabel: true },
    axisLine: { lineStyle: { color: tokens.grid } },
  },
  ...(months.length > 6
    ? {
        dataZoom: [
          { type: "slider", startValue: 0, endValue: 5, zoomLock: true },
        ],
      }
    : {}),
  yAxis: {
    type: "value",
    splitNumber: 3,
    axisLabel: {
      color: tokens.muted,
      formatter: (value) => formatCompact(String(value)),
      hideOverlap: true,
    },
    splitLine: { show: false },
  },
  series: [
    {
      name: "Reste prévisionnel de fin de mois",
      type: "bar",
      barMaxWidth: 42,
      labelLayout: { hideOverlap: true },
      markLine: {
        silent: true,
        symbol: "none",
        label: { show: false },
        lineStyle: { type: "solid", color: tokens.muted },
        data: [{ yAxis: 0 }],
      },
      label: {
        show: true,
        color: tokens.text,
        fontSize: 10,
        formatter: ({ value }) => signedForecastMoney(String(value), currency),
      },
      data: months.map((month) => ({
        value: Number(month.forecastRemaining),
        itemStyle: {
          color:
            Number(month.forecastRemaining) < 0
              ? tokens.expense
              : tokens.income || tokens.forecast,
          borderRadius:
            Number(month.forecastRemaining) < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0],
        },
        label: {
          position: Number(month.forecastRemaining) < 0 ? "bottom" : "top",
        },
      })),
    },
  ],
});
