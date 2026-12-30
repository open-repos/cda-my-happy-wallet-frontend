import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatMoney } from "../BudgetCalendar/budgetFormat";
import { EChart } from "../charts/EChart";
import {
  EXPENSE_CHART_TYPES,
  expensesChartHeight,
  expensesChartOption,
} from "../charts/homeChartOptions";
import { useChartTokens } from "../charts/useChartTokens";
import { useCategoryIconPack } from "../Categories/categoryIconPack";
import { CategoryMark } from "../Categories/CategoryLabel";
import { CategoryBreakdownSelect } from "../Analytics/CategoryBreakdownSelect";
import { SectionAnnouncement, SectionState } from "./SectionState";

const ChartTypeToggle = ({ type, onChange }) => (
  <fieldset className="budget-mode__group home-budget__chart-types">
    <legend className="sr-only">Type de graphique</legend>
    {EXPENSE_CHART_TYPES.map((option) => (
      <label
        key={option.value}
        className={`budget-mode__option${
          option.value === type ? " budget-mode__option--active" : ""
        }`}
      >
        <input
          type="radio"
          name="home-expenses-chart"
          value={option.value}
          checked={option.value === type}
          onChange={() => onChange(option.value)}
        />
        {option.label}
      </label>
    ))}
  </fieldset>
);

const percent = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  maximumFractionDigits: 0,
});

const ExpensesChart = ({ rows, currency, type, setType, detailed }) => {
  const tokens = useChartTokens();
  const { pack: icons } = useCategoryIconPack(
    rows.some((row) => row.icon && !row.emoji)
  );
  const option = useMemo(() => {
    const chart = expensesChartOption(
      rows,
      type,
      tokens,
      currency,
      icons ?? undefined
    );
    if (type === "pie" && detailed) chart.legend.show = false;
    return chart;
  }, [rows, type, tokens, currency, icons, detailed]);
  return (
    <>
      <ChartTypeToggle type={type} onChange={setType} />
      <EChart
        className={`home-chart home-chart--${type}`}
        option={option}
        style={{ height: `${expensesChartHeight(rows, type)}px` }}
        label={`Graphique des dépenses du mois par catégorie, ${
          rows.length
        } catégorie${
          rows.length > 1 ? "s" : ""
        }. Détail dans la liste qui suit.`}
      />
      <ul
        className={detailed ? "home-budget__expense-detail" : "sr-only"}
        aria-label="Dépenses par catégorie"
      >
        {rows.map((row, index) => (
          <li key={row.id}>
            {detailed && type === "pie" && (
              <span
                className="home-budget__expense-swatch"
                aria-hidden="true"
                style={{
                  backgroundColor: option.series[0].data[index].itemStyle.color,
                }}
              />
            )}
            {detailed && (row.icon || row.emoji) && (
              <CategoryMark category={row} />
            )}
            <span>
              {row.name} : {formatMoney(row.amount, currency)}
              {typeof row.share === "number" &&
                ` (${percent.format(row.share)})`}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
};

const TEXTS = {
  loadingText: "Chargement des dépenses…",
  errorText: "Les dépenses du mois n’ont pas pu être chargées.",
};

/** Dépenses réelles du mois par catégorie, en barres ou en secteurs (ECharts). */
export const ExpensesByCategoryCard = ({ section, currency }) => {
  const [type, setType] = useState("bar");
  return (
    <article
      className="home-budget__card"
      aria-labelledby="home-expenses-title"
    >
      <h2 id="home-expenses-title">Mes dépenses du mois par catégories</h2>
      {section.setParentCategoryId && (
        <CategoryBreakdownSelect
          id="home-expenses-category"
          className="home-budget__category-choice"
          parents={section.parents}
          selectedId={section.parentCategoryId}
          onChange={section.setParentCategoryId}
        />
      )}
      <SectionAnnouncement
        status={section.status}
        loadingKey={section.loadingKey}
        {...TEXTS}
      />
      {section.status !== "success" ? (
        <SectionState
          status={section.status}
          {...TEXTS}
          onRetry={section.reload}
        />
      ) : section.data.length === 0 ? (
        <p className="home-budget__empty">
          {section.parentCategoryId == null
            ? "Vous n’avez pas encore renseigné de dépense ce mois-ci."
            : "Aucune dépense dans cette catégorie ce mois-ci."}
        </p>
      ) : (
        <ExpensesChart
          rows={section.data}
          currency={currency}
          type={type}
          setType={setType}
          detailed={section.parentCategoryId != null}
        />
      )}
      <div className="home-budget__actions">
        <Link className="home-budget__button" to="/operations">
          Ajouter une dépense
        </Link>
        <Link
          className="home-budget__link"
          to="/analyses?metric=expense&groupBy=category&splitBy=none&chart=mosaic&period=month"
        >
          Explorer mes dépenses
        </Link>
      </div>
    </article>
  );
};
