import { MutationMessage } from "../components/Notifications/MutationMessage";
import { ActionButton } from "../components/Actions/ActionButton";
import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBullseye, faCalendarDays } from "@fortawesome/free-solid-svg-icons";
import addIcon from "../../assets/icons/add.svg";
import { FinancialGoalsSection } from "../components/FinancialGoals/FinancialGoalsSection";
import { MonthlyEventForm } from "../components/MonthlyEvents/MonthlyEventForm";
import { MonthlyEventList } from "../components/MonthlyEvents/MonthlyEventList";
import { useMonthlyEvents } from "../hooks/useMonthlyEvents";
import { LiveMessage } from "../components/LiveMessage";
import { useAnnouncesLoading } from "../hooks/useAnnouncesLoading";
import { SimulationControls } from "../components/Simulation/SimulationControls";
import "../../css/MonthlyEvents.css";

const currentMonth = () => new Date().toISOString().slice(0, 7);

function Objectifs() {
  const [search] = useSearchParams();
  const adjustedGoalId = Number(search.get("ajuster"));
  const month = useMemo(currentMonth, []);
  const state = useMonthlyEvents(month);
  const announcesLoading = useAnnouncesLoading(state.status, month);
  const [editedEvent, setEditedEvent] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const closeForm = () => {
    if (state.mutationStatus !== "loading") {
      setFormOpen(false);
      setEditedEvent(null);
    }
  };
  const save = async (event) => {
    const succeeded = editedEvent
      ? await state.updateEvent(editedEvent.id, event)
      : await state.createEvent(event);
    if (succeeded) closeForm();
  };
  const remove = async () => {
    if (editedEvent && (await state.deleteEvent(editedEvent.id))) closeForm();
  };
  return (
    <main className="objEv-container monthly-events-page">
      <h1 className="objectives-page-title">Objectifs et événements</h1>
      <nav className="objectives-page-links" aria-label="Aller à la section">
        <a
          className="monthly-event-button monthly-event-button--secondary"
          href="#goals-title"
        >
          <FontAwesomeIcon icon={faBullseye} aria-hidden="true" /> Objectifs
        </a>
        <a
          className="monthly-event-button monthly-event-button--secondary"
          href="#monthly-events-title"
        >
          <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" />{" "}
          Événements
        </a>
      </nav>
      <SimulationControls />
      <FinancialGoalsSection initialGoalId={adjustedGoalId} />
      <header className="monthly-events-header">
        <div>
          <p className="monthly-events-eyebrow">Prévisions</p>
          <h2 id="monthly-events-title" tabIndex={-1}>
            Événements mensuels
          </h2>
          <p>
            Anticipez les entrées et dépenses qui influenceront votre budget.
          </p>
        </div>
        <ActionButton
          action="add"
          type="button"
          className="monthly-event-button"
          onClick={() => {
            setEditedEvent(null);
            setFormOpen(true);
          }}
          disabled={state.status !== "success"}
        >
          Ajouter un événement
        </ActionButton>
      </header>
      <MutationMessage
        success={state.mutationStatus === "success"}
        message={state.message}
        isError={state.status === "error" || state.mutationStatus === "error"}
        className="monthly-events-message"
        errorClassName="monthly-events-message--error"
      />
      {/* Chargement annoncé par une région live toujours montée (#164), sauf
          pour une actualisation : seul son résultat est annoncé (#171). */}
      <LiveMessage
        message={announcesLoading ? "Chargement des événements…" : ""}
        visible={false}
      />
      {state.status === "loading" && (
        <section className="monthly-events-state">
          <span className="monthly-events-loader" aria-hidden="true" />
          <h2>Chargement des événements…</h2>
        </section>
      )}
      {state.status === "error" && (
        <section className="monthly-events-state">
          <h2>Les événements sont momentanément indisponibles</h2>
          <p>Vos données restent inchangées.</p>
          <button
            type="button"
            className="monthly-event-button"
            onClick={state.retry}
          >
            Réessayer
          </button>
        </section>
      )}
      {state.status === "success" && state.events.length === 0 && (
        <section className="monthly-events-state">
          <h2>Aucun événement prévu</h2>
          <p>
            Ajoutez une dépense ou une entrée future, ponctuelle ou mensuelle.
          </p>
          <ActionButton
            action="add"
            type="button"
            className="monthly-event-button"
            onClick={() => setFormOpen(true)}
          >
            Ajouter mon premier événement
          </ActionButton>
        </section>
      )}
      {state.status === "success" && state.events.length > 0 && (
        <section
          className="monthly-events-list"
          aria-labelledby="monthly-events-list-title"
        >
          <div className="monthly-events-list__heading">
            <h2 id="monthly-events-list-title">Vos événements</h2>
            <span>
              {state.events.length} enregistré
              {state.events.length > 1 ? "s" : ""}
            </span>
          </div>
          <MonthlyEventList
            events={state.events}
            onEdit={(event) => {
              setEditedEvent(event);
              setFormOpen(true);
            }}
          />
        </section>
      )}
      {formOpen && (
        <MonthlyEventForm
          key={editedEvent?.id || "new"}
          event={editedEvent}
          isSaving={state.mutationStatus === "loading"}
          onCancel={closeForm}
          onSave={save}
          onDelete={remove}
        />
      )}
    </main>
  );
}

export default Objectifs;
