import { MutationMessage } from "../components/Notifications/MutationMessage";
import { Button } from "../components/Actions/Button";
import { ActionButton } from "../components/Actions/ActionButton";
import { useQuickAdd } from "../components/QuickAdd/QuickAddContext";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import { MonthlyEventForm } from "../components/MonthlyEvents/MonthlyEventForm";
import { OneOffOperationForm } from "../components/OneOffOperations/OneOffOperationForm";
import { BudgetSummary } from "../components/BudgetCalendar/BudgetSummary";
import { CalendarModeToggle } from "../components/BudgetCalendar/CalendarModeToggle";
import { RealizeOccurrenceForm } from "../components/BudgetCalendar/RealizeOccurrenceForm";
import { LiveMessage } from "../components/LiveMessage";
import { useAnnouncesLoading } from "../hooks/useAnnouncesLoading";
import {
  formatCompact,
  formatMoney,
  longDate,
  monthLabel,
} from "../components/BudgetCalendar/budgetFormat";
import {
  CalendarMarkers,
  CalendarLegend,
} from "../components/BudgetCalendar/CalendarMarkers";
import { CalendarElements } from "../components/BudgetCalendar/CalendarElements";
import {
  calendarCounts,
  calendarCountLabel,
  CALENDAR_TYPES,
} from "../utils/calendarContent";
import { theoreticalDailyShare, theoreticalToDate } from "../utils/homeBudget";
import { useBudgetCalendar } from "../hooks/useBudgetCalendar";
import { useMonthlyEvents } from "../hooks/useMonthlyEvents";
import { useSimulation } from "../components/Simulation/SimulationContext";
import { SimulationPanel } from "../components/Simulation/SimulationPanel";
import { PlanningActions } from "../components/Simulation/PlanningActions";
import { monthlyEventsService } from "../services/monthlyEventsService";
import { SavingsOccurrenceList } from "../components/MonthEnd/SavingsOccurrenceList";
import "../../css/MonthlyEvents.css";
import "../../css/Operations.css";
import "../../css/BudgetCalendar.css";
const MODE_STORAGE_KEY = "mhw.calendar.mode";
const toMonth = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
const toDate = (date) =>
  `${toMonth(date)}-${String(date.getUTCDate()).padStart(2, "0")}`;
const monthDate = (month) => new Date(`${month}-01T00:00:00.000Z`);
const shiftMonth = (month, offset) => {
  const date = monthDate(month);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return toMonth(date);
};
const calendarDays = (month) => {
  const first = monthDate(month);
  first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  return Array.from(
    {
      length: 42,
    },
    (_, index) => {
      const day = new Date(first);
      day.setUTCDate(first.getUTCDate() + index);
      return toDate(day);
    }
  );
};
const parisToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const readMode = () => {
  try {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    return ["markers", "expenses", "forecast"].includes(stored)
      ? stored
      : "markers";
  } catch {
    return "markers";
  }
};

/** Valeur courte d'une case selon le mode : aucune, dépenses ou prévisionnel. */
const cellValue = (mode, day) => {
  if (!day || mode === "markers") return null;
  if (mode === "expenses") {
    return Number(day.expense) > 0 ? `−${formatCompact(day.expense)}` : null;
  }
  return day.dailyRemaining === null ? null : formatCompact(day.dailyRemaining);
};
const cellLabel = (
  date,
  day,
  pendingCount,
  overdueCount,
  currency,
  potentialCount = 0,
  theoretical = null
) => {
  const parts = [longDate(date)];
  if (day && Number(day.expense) > 0)
    parts.push(`dépenses ${formatMoney(day.expense, currency)}`);
  if (day && Number(day.income) > 0)
    parts.push(`entrées ${formatMoney(day.income, currency)}`);
  if (pendingCount > 0)
    parts.push(
      `${pendingCount} événement${pendingCount > 1 ? "s" : ""} prévu${
        pendingCount > 1 ? "s" : ""
      }`
    );
  if (overdueCount > 0) parts.push(`${overdueCount} en retard`);
  if (potentialCount > 0)
    parts.push(
      `${potentialCount} élément${potentialCount > 1 ? "s" : ""} potentiel${
        potentialCount > 1 ? "s" : ""
      }`
    );
  if (day && day.dailyRemaining !== null)
    parts.push(
      `reste à vivre du jour ${formatMoney(day.dailyRemaining, currency)}${
        theoretical
          ? ` sur ${formatMoney(theoretical, currency)} théorique`
          : ""
      }`
    );
  return parts.join(", ");
};
function Calendrier() {
  const simulation = useSimulation();
  const quickAdd = useQuickAdd();
  const today = parisToday();
  const [searchParams] = useSearchParams();
  // `?mois=AAAA-MM` ouvre un mois passé ou courant, par exemple depuis une
  // décision de fin de mois (#396).
  const [month, setMonth] = useState(() => {
    const requested = searchParams.get("mois");
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(requested || "") &&
      requested <= today.slice(0, 7)
      ? requested
      : today.slice(0, 7);
  });
  const [selectedDate, setSelectedDate] = useState(null);
  const [mode, setMode] = useState(readMode);
  const [form, setFormValue] = useState(null);
  const formTrigger = useRef(null),
    formWasOpen = useRef(false);
  const setForm = (value, trigger = document.activeElement) => {
    if (value && !form) formTrigger.current = trigger;
    setFormValue(value);
    simulation.setActiveForm(value ? "calendar" : null);
  };
  const visibleForm =
    !simulation.available || simulation.activeForm === "calendar" ? form : null;
  useEffect(() => {
    if (formWasOpen.current && !visibleForm)
      requestAnimationFrame(() => {
        const trigger = formTrigger.current;
        if (trigger?.isConnected && !trigger.disabled) {
          trigger.focus({ preventScroll: true });
          return;
        }
        // A realized occurrence disappears from the list on refresh.
        document
          .getElementById("budget-events-title")
          ?.focus({ preventScroll: true });
      });
    formWasOpen.current = Boolean(visibleForm);
  }, [visibleForm]);
  const budget = useBudgetCalendar(month, selectedDate);
  const events = useMonthlyEvents(month);
  const announcesSummaryLoading = useAnnouncesLoading(
    budget.summaryStatus,
    month
  );
  const announcesContentLoading = useAnnouncesLoading(
    budget.operationsStatus,
    month
  );
  // Garder le déclencheur focalisable pendant les actualisations suivantes.
  const [eventsLoaded, setEventsLoaded] = useState(false);
  useEffect(() => {
    if (events.status === "success") setEventsLoaded(true);
  }, [events.status]);
  const days = useMemo(() => calendarDays(month), [month]);
  useEffect(() => {
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // La préférence est une commodité locale : son absence est sans effet.
    }
  }, [mode]);
  const summaryDays = useMemo(
    () => new Map((budget.summary?.days || []).map((day) => [day.date, day])),
    [budget.summary]
  );
  const currency = budget.summary?.currency || "EUR";
  const selectedDay = selectedDate ? summaryDays.get(selectedDate) : null;
  const selectedTheoretical =
    selectedDate && budget.summary
      ? theoreticalToDate(budget.summary, selectedDate)
      : null;
  const isSaving =
    budget.mutationStatus === "loading" ||
    events.mutationStatus === "loading" ||
    simulation.mutationStatus === "loading";
  const changeMonth = (offset) => {
    setMonth(shiftMonth(month, offset));
    setSelectedDate(null);
  };
  const selectDay = (date) => {
    if (!date.startsWith(month)) setMonth(date.slice(0, 7));
    setSelectedDate(date === selectedDate ? null : date);
  };
  const closeForm = () => setForm(null);
  const defaultOperationDate =
    selectedDate ?? (month === today.slice(0, 7) ? today : `${month}-01`);
  useEffect(() => {
    if (quickAdd.available) quickAdd.setCalendarDate(defaultOperationDate);
    return () => {
      if (quickAdd.available) quickAdd.setCalendarDate(null);
    };
  }, [defaultOperationDate, quickAdd.setCalendarDate]);
  const openCreation = (kind, event) => {
    if (quickAdd.available)
      quickAdd.open(kind, defaultOperationDate, event?.currentTarget);
    else
      setForm({
        type:
          kind === "event"
            ? "create-event"
            : kind === "potential"
            ? "create-potential"
            : "create",
      });
  };
  const budgetMessage = (
    <MutationMessage
      success={budget.mutationStatus === "success"}
      message={budget.message.text}
      isError={budget.message.tone === "error"}
      className="monthly-events-message"
      errorClassName="monthly-events-message--error"
    />
  );
  return (
    <main className="calendrier-container monthly-events-page budget-calendar">
      <header className="monthly-events-header budget-calendar__header">
        <div>
          <p className="monthly-events-eyebrow">Budget</p>
          <h1>Calendrier</h1>
        </div>
        <Link
          className="monthly-event-button monthly-event-button--secondary"
          to="/prochains-mois"
        >
          Prochains mois
        </Link>
      </header>
      {visibleForm?.type !== "realize" && budgetMessage}
      <MutationMessage
        success={events.mutationStatus === "success"}
        message={events.message || ""}
        isError={events.status === "error" || events.mutationStatus === "error"}
        className="monthly-events-message"
        errorClassName="monthly-events-message--error"
      />

      {/* Une actualisation n'annonce que son résultat, pas le chargement
          (#171). */}
      <LiveMessage
        message={
          announcesSummaryLoading
            ? "Calcul de votre budget…"
            : budget.summaryStatus === "error"
            ? "Votre budget n’a pas pu être calculé."
            : ""
        }
        isError={budget.summaryStatus === "error"}
        visible={false}
      />
      <BudgetSummary
        summary={budget.summary}
        status={budget.summaryStatus}
        month={month}
        onRetry={budget.retry}
      />
      <SavingsOccurrenceList />
      <SimulationPanel month={month} disabled={isSaving} />

      <div className="budget-calendar__layout">
        <section
          className="monthly-calendar"
          aria-labelledby="calendar-month-title"
        >
          <div className="budget-calendar__toolbar">
            <div className="budget-calendar__navigation">
              <button
                type="button"
                className="monthly-event-icon-button"
                onClick={() => changeMonth(-1)}
                aria-label="Mois précédent"
              >
                <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
              </button>
              <h2 id="calendar-month-title">{monthLabel(month)}</h2>
              <button
                type="button"
                className="monthly-event-icon-button"
                onClick={() => changeMonth(1)}
                aria-label="Mois suivant"
              >
                <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
              </button>
              {month !== today.slice(0, 7) && (
                <button
                  type="button"
                  className="budget-link-button"
                  onClick={() => {
                    setMonth(today.slice(0, 7));
                    setSelectedDate(null);
                  }}
                >
                  Aujourd’hui
                </button>
              )}
            </div>
            <div className="budget-calendar__quick-add">
              <ActionButton
                action="add"
                type="button"
                className="monthly-event-button"
                onClick={(event) =>
                  openCreation(quickAdd.available ? "menu" : "expense", event)
                }
                disabled={isSaving}
              >
                {selectedDate
                  ? `Ajouter le ${longDate(selectedDate)}`
                  : "Ajouter au calendrier"}
              </ActionButton>
            </div>
          </div>
          <CalendarModeToggle mode={mode} onChange={setMode} />
          {mode === "forecast" && budget.summary && (
            <p
              className="budget-calendar__theoretical"
              role="note"
              aria-label="Repère théorique du calendrier"
            >
              Théorique {formatMoney(budget.summary.base, currency)} · part du
              jour{" "}
              {formatMoney(theoreticalDailyShare(budget.summary), currency)}
            </p>
          )}
          <div className="monthly-calendar__weekdays" aria-hidden="true">
            {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="monthly-calendar__grid">
            {days.map((date) => {
              const day = summaryDays.get(date);
              const inMonth = date.startsWith(month);
              const contents = budget.content.filter(
                (item) => item.date === date
              );
              const counts = calendarCounts(contents);
              const ready = budget.operationsStatus === "success";
              const value = inMonth ? cellValue(mode, day) : null;
              const className = [
                "monthly-calendar__day",
                "budget-day",
                inMonth ? "" : "monthly-calendar__day--outside",
                date === today ? "monthly-calendar__day--today" : "",
                date === selectedDate ? "monthly-calendar__day--selected" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <button
                  key={date}
                  type="button"
                  className={className}
                  onClick={() => selectDay(date)}
                  aria-pressed={date === selectedDate}
                  aria-label={`${cellLabel(
                    date,
                    inMonth ? day : null,
                    0,
                    0,
                    currency,
                    0,
                    inMonth && day && budget.summary
                      ? theoreticalToDate(budget.summary, date).amount
                      : null
                  )}${
                    ready
                      ? CALENDAR_TYPES.filter((t) => counts[t.key] > 0)
                          .map(
                            (t) =>
                              `, ${calendarCountLabel(t.key, counts[t.key])}`
                          )
                          .join("")
                      : budget.operationsStatus === "error"
                      ? ", contenu indisponible"
                      : ", chargement du contenu"
                  }`}
                >
                  <span className="budget-day__number">
                    {Number(date.slice(8, 10))}
                  </span>
                  {value && (
                    <span
                      className={`budget-day__value${
                        value.startsWith("−") || value.startsWith("-")
                          ? " budget-amount--negative"
                          : ""
                      }`}
                      aria-hidden="true"
                    >
                      {value}
                    </span>
                  )}
                  {inMonth && ready && <CalendarMarkers counts={counts} />}
                </button>
              );
            })}
          </div>
          <CalendarLegend />
        </section>

        <section
          className="monthly-calendar-day budget-events"
          aria-labelledby="budget-events-title"
        >
          <h2 id="budget-events-title" tabIndex={-1}>
            {selectedDate
              ? `Éléments du ${longDate(selectedDate)}`
              : `Éléments de ${monthLabel(month)}`}
          </h2>
          {selectedDate && selectedDay?.dailyRemaining != null && (
            <p className="budget-day-remaining">
              Reste à vivre du jour :{" "}
              <strong>
                {formatMoney(selectedDay.dailyRemaining, currency)}
              </strong>
              {selectedTheoretical && (
                <>
                  {" / "}
                  <strong>
                    {formatMoney(selectedTheoretical.amount, currency)}
                  </strong>{" "}
                  théorique.{" "}
                  {selectedTheoretical.lastDay
                    ? "Le théorique vaut votre socle complet du mois"
                    : `Le théorique cumule votre part quotidienne (${formatMoney(
                        theoreticalDailyShare(budget.summary),
                        currency
                      )} × ${selectedTheoretical.day} jour${
                        selectedTheoretical.day > 1 ? "s" : ""
                      })`}{" "}
                  ; le reste à vivre du jour en retire les dépenses et y ajoute
                  les entrées saisies ou prévues jusqu’à cette date.
                </>
              )}
            </p>
          )}
          <PlanningActions
            onOperation={(event) => openCreation("expense", event)}
            onEvent={(event) => openCreation("event", event)}
            onPotential={(event) => openCreation("potential", event)}
            disabled={isSaving}
            eventDisabled={isSaving || !eventsLoaded}
          />
          {selectedDate && (
            <button
              type="button"
              className="budget-link-button"
              onClick={() => setSelectedDate(null)}
            >
              Tout le mois
            </button>
          )}
          <LiveMessage
            message={
              announcesContentLoading
                ? "Chargement des éléments…"
                : budget.operationsStatus === "error"
                ? "Les éléments n’ont pas pu être chargés."
                : ""
            }
            isError={budget.operationsStatus === "error"}
          />
          {budget.operationsStatus === "error" && (
            <Button onClick={budget.retry}>Réessayer les éléments</Button>
          )}
          {budget.operationsStatus === "success" &&
            (budget.content.filter((item) =>
              selectedDate
                ? item.date === selectedDate
                : item.date.startsWith(month)
            ).length === 0 ? (
              <p>Aucun élément {selectedDate ? "ce jour." : "ce mois."}</p>
            ) : (
              <CalendarElements
                items={budget.content.filter((item) =>
                  selectedDate
                    ? item.date === selectedDate
                    : item.date.startsWith(month)
                )}
                budget={budget}
                disabled={isSaving}
                onRealize={(occurrence, trigger) =>
                  setForm({ type: "realize", occurrence }, trigger)
                }
              />
            ))}
        </section>
      </div>

      {visibleForm?.type === "realize" && (
        <RealizeOccurrenceForm
          occurrence={form.occurrence}
          categories={budget.categories}
          defaultDate={
            form.occurrence.occurrenceDate.slice(0, 7) < today.slice(0, 7)
              ? today
              : form.occurrence.occurrenceDate
          }
          isSaving={isSaving}
          feedback={budgetMessage}
          onCancel={closeForm}
          onSave={async (body) => {
            if (await budget.realizeOccurrence(form.occurrence, body))
              closeForm();
          }}
        />
      )}
      {visibleForm?.type === "create" && (
        <OneOffOperationForm
          categories={budget.categories}
          initialDate={defaultOperationDate}
          isSaving={isSaving}
          onCancel={closeForm}
          onSave={async (operation) => {
            if (await budget.createOperation(operation)) closeForm();
          }}
        />
      )}
      {visibleForm?.type === "create-event" && (
        <MonthlyEventForm
          initialDate={defaultOperationDate}
          isSaving={isSaving}
          onCancel={closeForm}
          onSave={async (event) => {
            if (await events.createEvent(event)) {
              await budget.retry();
              closeForm();
            }
          }}
        />
      )}
      {visibleForm?.type === "create-potential" && (
        <MonthlyEventForm
          initialDate={defaultOperationDate}
          formTitle="Ajouter un élément potentiel"
          minStartDate={`${today.slice(0, 7)}-01`}
          isSaving={isSaving}
          onCancel={closeForm}
          onSave={async (event) => {
            if (
              await simulation.mutate(
                () => monthlyEventsService.createPotentialEvent(event),
                "Élément potentiel enregistré. Activez la Simulation pour voir son effet."
              )
            )
              closeForm();
          }}
        />
      )}
    </main>
  );
}
export default Calendrier;
