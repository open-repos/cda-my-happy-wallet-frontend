import React, { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChartColumn,
  faEnvelope,
  faFilter,
  faRightLeft,
} from "@fortawesome/free-solid-svg-icons";
import {
  formatMoney,
  longDate,
} from "../components/BudgetCalendar/budgetFormat";
import { EChart } from "../components/charts/EChart";
import {
  analyticsChartOption,
  pieSlices,
} from "../components/charts/analyticsChartOptions";
import { useChartTokens } from "../components/charts/useChartTokens";
import { AnalyticsTable } from "../components/Analytics/AnalyticsTable";
import { CategoryBreakdownSelect } from "../components/Analytics/CategoryBreakdownSelect";
import { CategoryColumns } from "../components/Analytics/CategoryColumns";
import { CategoryMark } from "../components/Categories/CategoryLabel";
import { useCategoryIconPack } from "../components/Categories/categoryIconPack";
import { indexCategories } from "../utils/categoryHierarchy";
import { LiveMessage } from "../components/LiveMessage";
import { useAnalytics } from "../hooks/useAnalytics";
import { useCategoryRanks } from "../hooks/useCategoryRanks";
import {
  CHART_TYPES,
  GROUPINGS,
  METRICS,
  PERIODS,
  SPLITS,
  allowedChartTypes,
  bucketLabel,
  isCivilDate,
  isTemporal,
  parisToday,
  parseExplorerParams,
  rangeProblem,
  toApiQuery,
  toSearchParams,
  withCategoryLabels,
} from "../utils/analyticsExplorer";
import "../../css/Analyses.css";
import { EnvelopeSection } from "../components/Envelopes/EnvelopeSection";

const LOADING = "Chargement du graphique…";
const EMPTY = "Aucune opération sur cette période.";
const ERRORS = {
  ANALYTICS_RANGE_TOO_LARGE:
    "Trop de points à afficher pour cette période : réduisez la période ou choisissez un regroupement plus large.",
  ANALYTICS_QUERY_INVALID: "La date de début doit précéder la date de fin.",
  ANALYTICS_PARENT_NOT_FOUND:
    "Cette catégorie principale n’est plus disponible. Choisissez une autre catégorie ou affichez l’ensemble.",
};

const Select = ({ id, label, value, options, onChange }) => (
  <div className="analytics-field">
    <label htmlFor={id}>{label}</label>
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </div>
);

/** Graphique et tableau partagent les tokens et, en secteurs, les couleurs. */
const part = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const drillable = (key) => /^[1-9]\d*$/.test(key);

const Result = ({ data, state, ranks, categories, onOpen }) => {
  const tokens = useChartTokens();
  const { metric: metricValue, chart: chartValue } = state;
  const { pack } = useCategoryIconPack(
    data.buckets.some((bucket) => bucket.icon && !bucket.emoji)
  );
  const [picked, setPicked] = useState(null);
  const category = data.groupBy === "category";
  const stack =
    category && chartValue === "stacked" && state.parentCategoryId == null;
  const option = useMemo(
    () =>
      analyticsChartOption(
        data,
        {
          metric: metricValue,
          chart: category && chartValue === "stacked" ? "bar" : chartValue,
        },
        tokens,
        ranks,
        pack
      ),
    [data, metricValue, chartValue, tokens, ranks, pack, category]
  );
  const slices = useMemo(
    () =>
      metricValue !== "net" && (category || chartValue === "pie")
        ? pieSlices(data, metricValue, tokens, ranks)
        : null,
    [data, metricValue, chartValue, tokens, ranks, category]
  );
  const metric = METRICS.find((item) => item.value === metricValue).label;
  const chart = CHART_TYPES.find((item) => item.value === chartValue).label;
  const total = data.buckets.reduce(
    (sum, bucket) => sum + Math.round(Number(bucket[metricValue]) * 100),
    0
  );
  const chosen = data.buckets.find(({ key }) => key === picked);
  const activate = (key) => {
    if (category && state.parentCategoryId == null && drillable(key))
      onOpen(Number(key));
    else setPicked((previous) => (previous === key ? null : key));
  };
  return (
    <>
      <p className="analytics__total">
        {metric} · Total filtré{" "}
        {formatMoney((total / 100).toFixed(2), data.currency)}
      </p>
      {stack ? (
        <CategoryColumns
          data={data}
          state={state}
          categories={categories}
          onOpen={onOpen}
        />
      ) : (
        <EChart
          className="analytics-chart"
          option={option}
          onItemClick={({ data: item }) => {
            if (category && item?.key != null) activate(item.key);
          }}
          label={`Graphique en ${chart.toLowerCase()} : ${metric.toLowerCase()} du ${longDate(
            state.from
          )} au ${longDate(state.to)}, ${data.buckets.length} valeurs. ${
            slices ? "Couleurs, montants et parts" : "Détail"
          } dans le tableau qui suit.`}
        />
      )}
      {chosen && !stack && (
        <p className="analytics__point" role="status">
          <CategoryMark category={chosen} />{" "}
          <strong>{bucketLabel(chosen, data.groupBy)}</strong> ·{" "}
          {formatMoney(chosen[metricValue], data.currency)}
          {slices?.find(({ key }) => key === picked) &&
            ` · ${part.format(slices.find(({ key }) => key === picked).share)}`}
        </p>
      )}
      <AnalyticsTable
        data={data}
        metric={metricValue}
        slices={slices}
        onSelect={category && !stack ? activate : undefined}
        canSelect={(key) => state.parentCategoryId != null || drillable(key)}
        activeKey={picked}
        drillDown={category && state.parentCategoryId == null}
      />
    </>
  );
};

/** Explorateur : indicateur, regroupement, ventilation, type et période dans l'URL. */
const Analyses = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingSearch = useRef(null);
  const heading = useRef(null);
  const envelopeView =
    searchParams.get("view") === "envelopes" ||
    (!searchParams.has("view") &&
      (searchParams.has("envelopeMonth") || searchParams.has("occurrence")));
  const today = parisToday();
  const state = parseExplorerParams(searchParams, today);
  const problem = rangeProblem(
    state.from,
    state.to,
    state.groupBy,
    state.splitBy
  );
  const query = toApiQuery(state);
  const result = useAnalytics(query, problem);
  // Mêmes couleurs de catégorie que l'accueil (#172), lues une fois pour la
  // page : un changement de filtre ne les relit pas et ne les fait pas varier.
  const palette = useCategoryRanks();
  const categories = useMemo(
    () => indexCategories(palette.categories ?? []),
    [palette.categories]
  );
  const chartData = useMemo(
    () => (result.data ? withCategoryLabels(result.data, categories) : null),
    [result.data, categories]
  );
  const parents = (palette.categories ?? []).filter(
    (category) => category.parentId == null
  );
  const parentsFromTotals =
    state.groupBy === "category" && state.parentCategoryId == null
      ? (result.data?.buckets ?? [])
          .filter(
            (bucket) =>
              /^[1-9]\d*$/.test(bucket.key) &&
              !categories.has(Number(bucket.key))
          )
          .map(({ key, label }) => ({
            id: Number(key),
            name: label ?? "Catégorie",
          }))
      : [];
  const status =
    result.status === "success" && !palette.settled ? "loading" : result.status;
  const errorText =
    ERRORS[result.code] ??
    "Le graphique n’a pas pu être chargé. Vérifiez votre connexion puis réessayez.";
  const announcement =
    status === "loading"
      ? LOADING
      : result.status === "invalid"
      ? result.message
      : result.status === "error"
      ? errorText
      : result.status === "empty"
      ? EMPTY
      : "";

  // Plusieurs choix peuvent précéder le rendu qui confirme la navigation.
  const currentParams = () =>
    pendingSearch.current?.base === searchParams
      ? pendingSearch.current.params
      : searchParams;
  const navigateTo = (params, options) => {
    pendingSearch.current = { base: searchParams, params };
    setSearchParams(params, options);
  };

  // Les dates saisies remplacent l'entrée d'historique au lieu d'en ajouter.
  const update = (changes, { replace = false } = {}) => {
    const current = currentParams();
    const next = { ...parseExplorerParams(current, today), ...changes };
    // Normalise les combinaisons incompatibles avant d'écrire l'URL.
    const params = toSearchParams(
      parseExplorerParams(toSearchParams(next), today)
    );
    for (const key of ["view", "envelopeMonth", "occurrence"]) {
      if (current.has(key)) params.set(key, current.get(key));
    }
    navigateTo(params, { replace });
  };
  const openCategory = (parentCategoryId) => {
    update({ parentCategoryId });
    heading.current?.focus({ preventScroll: true });
  };
  const parentName = [...parents, ...parentsFromTotals].find(
    ({ id }) => id === state.parentCategoryId
  )?.name;
  const chooseView = (view) => {
    const params = new URLSearchParams(currentParams());
    params.set("view", view);
    navigateTo(params);
  };

  const chartOptions = CHART_TYPES.filter((option) =>
    allowedChartTypes(state.groupBy, state.splitBy, state.metric).includes(
      option.value
    )
  );

  return (
    <main className="analytics">
      <header className="analytics__header">
        <h1>
          <FontAwesomeIcon icon={faChartColumn} aria-hidden="true" /> Analyses
        </h1>
        <div
          className="analytics__views"
          role="group"
          aria-label="Source des analyses"
        >
          <button
            type="button"
            className="analytics__button"
            aria-pressed={!envelopeView}
            onClick={() => chooseView("operations")}
          >
            <FontAwesomeIcon icon={faRightLeft} aria-hidden="true" /> Opérations
          </button>
          <button
            type="button"
            className="analytics__button"
            aria-pressed={envelopeView}
            onClick={() => chooseView("envelopes")}
          >
            <FontAwesomeIcon icon={faEnvelope} aria-hidden="true" /> Enveloppes
          </button>
        </div>
      </header>
      {envelopeView && <EnvelopeSection analysis />}

      <div className="analytics__operation-view" hidden={envelopeView}>
        <details className="analytics__filters">
          <summary>
            <FontAwesomeIcon icon={faFilter} aria-hidden="true" /> Filtres
            <span className="analytics__hint">
              {METRICS.find(({ value }) => value === state.metric).label} ·{" "}
              {GROUPINGS.find(({ value }) => value === state.groupBy).label}
              {state.splitBy !== "none" &&
                ` · ${
                  SPLITS.find(({ value }) => value === state.splitBy).label
                }`}
            </span>
          </summary>
          <form
            className="analytics__controls"
            onSubmit={(event) => event.preventDefault()}
          >
            <Select
              id="analytics-metric"
              label="Indicateur"
              value={state.metric}
              options={METRICS}
              onChange={(metric) => update({ metric })}
            />
            <Select
              id="analytics-group"
              label="Regrouper par"
              value={state.groupBy}
              options={GROUPINGS.filter(
                (option) => option.value !== "kind" || state.metric === "net"
              )}
              onChange={(groupBy) => update({ groupBy })}
            />
            {isTemporal(state.groupBy) && (
              <Select
                id="analytics-split"
                label="Ventiler"
                value={state.splitBy}
                options={SPLITS.filter(
                  (option) => option.value !== "kind" || state.metric === "net"
                )}
                onChange={(splitBy) => update({ splitBy })}
              />
            )}
          </form>
        </details>

        {/* États annoncés par des régions live toujours montées (#164, #171) ;
          les copies visibles sont masquées aux lecteurs d'écran. */}
        <LiveMessage
          message={announcement}
          isError={result.status === "invalid" || result.status === "error"}
          visible={false}
        />
        <section className="analytics__result">
          <div>
            <h2 ref={heading} tabIndex={-1}>
              {state.parentCategoryId != null
                ? `Sous-catégories${parentName ? ` · ${parentName}` : ""}`
                : state.groupBy === "category"
                ? "Répartition par catégorie"
                : "Résultat des opérations"}
            </h2>
            <p className="analytics__hint">
              {longDate(state.from)} – {longDate(state.to)}
            </p>
          </div>
          <div className="analytics__period">
            <Select
              id="analytics-chart"
              label="Type de graphique"
              value={state.chart}
              options={chartOptions}
              onChange={(chart) => update({ chart })}
            />
            <Select
              id="analytics-period"
              label="Période"
              value={state.period}
              options={PERIODS}
              onChange={(period) => update({ period })}
            />
            {state.period === "custom" && (
              <>
                <div className="analytics-field">
                  <label htmlFor="analytics-from">Du</label>
                  <input
                    id="analytics-from"
                    type="date"
                    value={state.from}
                    onChange={(event) =>
                      isCivilDate(event.target.value) &&
                      update({ from: event.target.value }, { replace: true })
                    }
                  />
                </div>
                <div className="analytics-field">
                  <label htmlFor="analytics-to">Au</label>
                  <input
                    id="analytics-to"
                    type="date"
                    value={state.to}
                    onChange={(event) =>
                      isCivilDate(event.target.value) &&
                      update({ to: event.target.value }, { replace: true })
                    }
                  />
                </div>
              </>
            )}
          </div>
          {state.groupBy === "category" && (
            <div className="analytics__drill">
              {state.parentCategoryId != null && (
                <button
                  type="button"
                  className="analytics__button"
                  onClick={() => openCategory(null)}
                >
                  <span aria-hidden="true">←</span> Vue globale
                </button>
              )}
              <CategoryBreakdownSelect
                id="analytics-parent-category"
                className="analytics-field"
                parents={[...parents, ...parentsFromTotals]}
                selectedId={state.parentCategoryId}
                onChange={(parentCategoryId) => update({ parentCategoryId })}
              />
            </div>
          )}
          {status === "loading" && (
            <p className="analytics__state" aria-hidden="true">
              {LOADING}
            </p>
          )}
          {result.status === "invalid" && (
            <p className="analytics__state" aria-hidden="true">
              {result.message}
            </p>
          )}
          {result.status === "error" && (
            <div className="analytics__state">
              <p aria-hidden="true">{errorText}</p>
              {/* Un refus métier se reproduirait : seule l'erreur réseau se relance. */}
              {result.code === null && (
                <button
                  type="button"
                  className="analytics__button"
                  onClick={result.reload}
                >
                  Réessayer
                </button>
              )}
            </div>
          )}
          {result.status === "empty" && (
            <p className="analytics__state" aria-hidden="true">
              {EMPTY}
            </p>
          )}
          {status === "success" && (
            <Result
              data={chartData}
              state={state}
              ranks={palette.ranks}
              categories={categories}
              onOpen={openCategory}
            />
          )}
        </section>
      </div>
    </main>
  );
};

export default Analyses;
