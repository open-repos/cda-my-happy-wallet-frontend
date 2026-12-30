import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useBudgetForecast } from "../hooks/useBudgetForecast";
import {
  forecastQueryProblem,
  forecastToday,
  shiftForecastMonth,
} from "../utils/budgetForecast";
import {
  formatMoney,
  longDate,
  monthLabel,
} from "../components/BudgetCalendar/budgetFormat";
import { LiveMessage } from "../components/LiveMessage";
import { useAnnouncesLoading } from "../hooks/useAnnouncesLoading";
import { EChart } from "../components/charts/EChart";
import { useChartTokens } from "../components/charts/useChartTokens";
import {
  budgetForecastChartOption,
  signedForecastMoney,
} from "../components/charts/budgetForecastChartOptions";
import { SimulationPanel } from "../components/Simulation/SimulationPanel";
import {
  SimulationToggle,
  SimulationReadout,
} from "../components/Simulation/SimulationControls";
import { ActionButton } from "../components/Actions/ActionButton";
import { useQuickAdd } from "../components/QuickAdd/QuickAddContext";
import { useSimulation } from "../components/Simulation/SimulationContext";
import "../../css/MonthlyEvents.css";
import "../../css/BudgetCalendar.css";
import "../../css/BudgetForecast.css";

const columns = [
  ["carryIn", "Report prévisionnel"],
  ["plannedIncome", "Entrées prévues"],
  ["plannedExpense", "Dépenses prévues"],
  ["goalSavings", "Épargne des objectifs"],
  ["forecastRemaining", "Reste de fin de mois"],
  ["prudentMonthlyAllowance", "Disponible par mois"],
  ["prudentWeeklyAllowance", "Disponible par semaine"],
  ["prudentDailyAllowance", "Disponible par jour"],
];

export default function UpcomingMonths() {
  const simulation = useSimulation();
  const quickAdd = useQuickAdd();
  const today = forecastToday();
  const [from, setFrom] = useState(today.slice(0, 7));
  const [months, setMonths] = useState(6);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const query = { from, months, currency: "EUR" };
  const problem = forecastQueryProblem(query, today);
  const forecast = useBudgetForecast(query, problem);
  // Identité de la vue : période, horizon, devise et scénario, sans la
  // révision d'invalidation qui ne fait qu'actualiser les mêmes données.
  const announcesLoading = useAnnouncesLoading(
    forecast.status,
    JSON.stringify({ ...query, scenario: simulation.scenario })
  );
  const tokens = useChartTokens();
  const data = forecast.data;
  const focusedMonth =
    data?.months.find(({ month }) => month === selectedMonth) ??
    data?.months.find(
      ({ forecastRemaining }) => Number(forecastRemaining) < 0
    ) ??
    data?.months[0];
  const option = useMemo(
    () =>
      budgetForecastChartOption(
        data?.months || [],
        data?.currency || "EUR",
        tokens
      ),
    [data, tokens]
  );
  const message =
    problem ||
    (announcesLoading
      ? "Chargement des prévisions…"
      : forecast.status === "error"
      ? "Les prévisions n’ont pas pu être chargées."
      : "");

  return (
    <main className="monthly-events-page budget-forecast">
      <header className="monthly-events-header">
        <div>
          <p className="monthly-events-eyebrow">Planification</p>
          <h1>Prochains mois</h1>
          <p>Anticipez vos dépenses et votre épargne, mois après mois.</p>
        </div>
        <Link
          className="monthly-event-button monthly-event-button--secondary"
          to="/calendrier"
        >
          Calendrier
        </Link>
      </header>
      <section
        className="atelier-forecast-toolbar"
        aria-label="Période de prévision"
      >
        <div className="budget-forecast__filters">
          <label htmlFor="forecast-from">
            À partir de
            <input
              id="forecast-from"
              type="month"
              value={from}
              disabled={simulation.mutationStatus === "loading"}
              min={today.slice(0, 7)}
              max={shiftForecastMonth(today.slice(0, 7), 23)}
              onChange={(event) => setFrom(event.target.value)}
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? "forecast-problem" : undefined}
            />
          </label>
          <label htmlFor="forecast-months">
            <span>
              <span id="forecast-horizon-label">Horizon de prévision</span>{" "}
              <span aria-hidden="true">· {months} mois</span>
            </span>
            <input
              id="forecast-months"
              type="range"
              min="1"
              max="24"
              aria-labelledby="forecast-horizon-label"
              aria-valuetext={`${months} mois`}
              value={months}
              disabled={simulation.mutationStatus === "loading"}
              onChange={(event) => setMonths(Number(event.target.value))}
            />
            <span className="budget-forecast__range-limits">
              <span>1 mois</span>
              <span>24 mois</span>
            </span>
          </label>
        </div>
        <SimulationToggle compact />
        <ActionButton
          action="add"
          type="button"
          className="atelier-forecast-add"
          disabled={
            simulation.mutationStatus === "loading" ||
            Boolean(simulation.activeForm)
          }
          onClick={(event) =>
            quickAdd.open(
              "menu",
              from === today.slice(0, 7) ? today : `${from}-01`,
              event.currentTarget
            )
          }
        >
          Ajouter
        </ActionButton>
      </section>
      <SimulationReadout month={from} showToggle={false} />
      <LiveMessage
        message={message}
        isError={Boolean(problem) || forecast.status === "error"}
        visible={false}
      />
      {problem && (
        <p id="forecast-problem" className="budget-forecast__panel">
          {problem}
        </p>
      )}
      {!problem && forecast.status === "loading" && (
        <p className="budget-forecast__panel" aria-hidden="true">
          Chargement des prévisions…
        </p>
      )}
      {!problem && forecast.status === "error" && (
        <section className="budget-forecast__panel">
          <p aria-hidden="true">Les prévisions n’ont pas pu être chargées.</p>
          <button
            type="button"
            className="monthly-event-button"
            onClick={forecast.reload}
          >
            Réessayer
          </button>
        </section>
      )}
      {!problem && forecast.status === "empty" && (
        <p className="budget-forecast__panel">
          Aucune prévision pour cette période.
        </p>
      )}
      {!problem && forecast.status === "success" && data && (
        <>
          <section
            className="budget-forecast__panel"
            aria-labelledby="forecast-chart-title"
          >
            <h2 id="forecast-chart-title">Reste prévisionnel de fin de mois</h2>
            <p className="budget-help">
              Prévision du {longDate(data.referenceDate)}. Solde réel de départ
              : {formatMoney(data.currentRealRemaining, data.currency)}.
            </p>
            <EChart
              className="budget-forecast__chart"
              option={option}
              label="Reste prévisionnel de fin de mois. Les montants détaillés sont disponibles dans le tableau suivant."
              onItemClick={({ dataIndex }) =>
                setSelectedMonth(data.months[dataIndex]?.month)
              }
            />
            <p className="budget-help">
              Au-dessus de zéro, excédent. En dessous, déficit. Montants en{" "}
              {data.currency}.
            </p>
            {focusedMonth && (
              <div className="budget-forecast__month">
                <label htmlFor="forecast-selected-month">
                  Mois à consulter
                </label>
                <select
                  id="forecast-selected-month"
                  value={focusedMonth.month}
                  onChange={(event) => setSelectedMonth(event.target.value)}
                >
                  {data.months.map(({ month }) => (
                    <option key={month} value={month}>
                      {monthLabel(month)}
                    </option>
                  ))}
                </select>
                <p aria-live="polite">
                  {monthLabel(focusedMonth.month)} ·{" "}
                  <strong>
                    {signedForecastMoney(
                      focusedMonth.forecastRemaining,
                      data.currency
                    )}
                  </strong>
                  {Number(focusedMonth.forecastRemaining) < 0
                    ? " · Solde négatif"
                    : ""}
                </p>
              </div>
            )}
            {data.months.some(
              (month) => Number(month.forecastRemaining) < 0
            ) && (
              <p className="budget-forecast__negative-note">
                Les mois signalés « Solde négatif » présentent des dépenses et
                réservations supérieures au solde prévisionnel disponible.
              </p>
            )}
          </section>
          <section
            className="budget-forecast__panel"
            aria-labelledby="forecast-table-title"
          >
            <h2 id="forecast-table-title">Détail par mois</h2>
            <p id="forecast-table-help" className="budget-help">
              Le disponible par mois correspond au reste de fin de mois. Le jour
              et la semaine répartissent ce reste sur les jours restants ; une
              semaine couvre au plus sept jours. Le tableau défile
              horizontalement sur petit écran.
            </p>
            <div
              className="budget-forecast__scroll"
              role="region"
              aria-label="Tableau des prévisions, défilement horizontal"
              aria-describedby="forecast-table-help"
              tabIndex={0}
            >
              <table className="budget-forecast__table">
                <caption className="sr-only">Prévisions mensuelles</caption>
                <thead>
                  <tr>
                    <th scope="col">Mois</th>
                    {columns.map(([key, label]) => (
                      <th key={key} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.months.map((month) => (
                    <tr key={month.month}>
                      <th scope="row">
                        {monthLabel(month.month)}
                        {Number(month.forecastRemaining) < 0 && (
                          <span className="budget-forecast__warning">
                            Solde négatif
                          </span>
                        )}
                      </th>
                      {columns.map(([key]) => (
                        <td
                          key={key}
                          className={
                            Number(month[key]) < 0
                              ? "budget-amount--negative"
                              : undefined
                          }
                        >
                          {formatMoney(month[key], data.currency)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <details className="atelier-forecast-details">
        <summary>Éléments à confirmer et gestion de la Simulation</summary>
        <SimulationPanel month={from} readout={false} />
      </details>
      <details className="atelier-forecast-details">
        <summary>Comment sont établies ces prévisions ?</summary>
        <p className="budget-help">
          La prévision part du solde réel courant et tient compte des événements
          prévus, des charges et revenus fixes et des versements mensuels
          actuels de vos objectifs. La Simulation ajoute les éléments potentiels
          sans modifier les opérations réelles.
        </p>
      </details>
    </main>
  );
}
