import { DeleteConfirmation } from "../Actions/DeleteConfirmation";
import { ActionButton } from "../Actions/ActionButton";
import React, { useRef, useState } from "react";
import { OneOffOperationList } from "../OneOffOperations/OneOffOperationList";
import { PendingOccurrences } from "./PendingOccurrences";
import { formatMoney, longDate } from "./budgetFormat";
import { LiveMessage } from "../LiveMessage";
import { useSimulation } from "../Simulation/SimulationContext";
import { ConfirmDialog } from "../Forms/ConfirmDialog";

/** Reuses the operation inline editor and occurrence commands; owns no persistence. */
export const CalendarElements = ({ items, budget, disabled, onRealize }) => {
  const [editing, setEditing] = useState(null),
    [deleting, setDeleting] = useState(null),
    [canceling, setCanceling] = useState(null);
  const returnTo = useRef(null);
  const simulation = useSimulation();
  const restore = () =>
    requestAnimationFrame(() =>
      (returnTo.current?.isConnected
        ? returnTo.current
        : document.getElementById(returnTo.current?.id) ??
          document.querySelector('.budget-day[aria-pressed="true"]') ??
          document.querySelector(".budget-calendar__quick-add button")
      )?.focus()
    );
  const real = items.filter((i) => i.operation && i.nature === "real");
  const closeOccurrence = () => {
    setCanceling(null);
    restore();
  };
  return (
    <>
      {canceling && (
        <ConfirmDialog
          label={`Annuler l’échéance « ${canceling.title} » ?`}
          busy={disabled}
          error={budget.mutationStatus === "error" ? budget.message.text : ""}
          onCancel={closeOccurrence}
        >
          <p>
            {canceling.title} · {longDate(canceling.occurrenceDate)} ·{" "}
            {formatMoney(canceling.amount, canceling.currency)} prévus.
          </p>
          <div className="budget-occurrence__actions">
            <ActionButton
              action="cancel"
              disabled={disabled}
              onClick={closeOccurrence}
            >
              Garder l’échéance
            </ActionButton>
            <ActionButton
              action="delete"
              disabled={disabled}
              onClick={async () => {
                if (await budget.cancelOccurrence(canceling)) closeOccurrence();
              }}
            >
              Annuler l’échéance
            </ActionButton>
          </div>
        </ConfirmDialog>
      )}
      {deleting && (
        <DeleteConfirmation
          className="monthly-event-delete-confirmation"
          title={deleting.title}
          busy={disabled}
          returnFocusRef={returnTo}
          onCancel={() => {
            setDeleting(null);
            restore();
          }}
          onConfirm={async () => {
            if (await budget.deleteOperation(deleting.id)) {
              setDeleting(null);
              restore();
            }
          }}
        />
      )}
      {real.length > 0 && (
        <>
          <p className="budget-help">Opérations réelles · réalisées</p>
          <OneOffOperationList
            categories={budget.categories}
            operations={real.map((i) => i.operation)}
            editingId={editing?.id}
            onEdit={(o, e) => {
              returnTo.current = e.currentTarget;
              setEditing(o);
            }}
            onDelete={(o, e) => {
              returnTo.current = e.currentTarget;
              setDeleting(o);
            }}
            onSave={async (body) => {
              if (await budget.updateOperation(editing.id, body)) {
                setEditing(null);
                restore();
              }
            }}
            onCancel={() => {
              setEditing(null);
              restore();
            }}
            busy={disabled}
            mutationError={
              budget.mutationStatus === "error" ? budget.message.text : null
            }
          />
        </>
      )}
      {real
        .filter((i) => i.resolution)
        .map((i) => (
          <p key={i.key} className="budget-help">
            {i.title} : issue de l’occurrence du{" "}
            {longDate(i.resolution.occurrenceDate)}.
          </p>
        ))}
      {items.some((i) => i.nature === "planned") && (
        <PendingOccurrences
          occurrences={items
            .filter((i) => i.nature === "planned")
            .map((i) => i.occurrence)}
          disabled={disabled}
          onRealize={onRealize}
          onCancel={(occurrence, trigger) => {
            returnTo.current = trigger;
            setCanceling(occurrence);
          }}
        />
      )}
      <ul className="budget-occurrence-list">
        {items
          .filter((i) => ["potential", "decision"].includes(i.nature))
          .map((item) => (
            <li key={item.key} className="budget-occurrence">
              <div className="budget-occurrence__main">
                <strong>{item.title}</strong>
                <span>{longDate(item.date)}</span>
                <span>
                  {item.kind === "ENTREE" ? "Entrée" : "Dépense"} ·{" "}
                  {formatMoney(item.amount, item.currency)}
                </span>
                <span>{item.statusLabel}</span>
                {item.resolution?.operation && (
                  <span>
                    Opération liée : {item.resolution.operation.title}
                  </span>
                )}
              </div>
              {item.nature === "potential" && (
                <a
                  className="budget-occurrence__link"
                  href="#simulation-panel-title"
                >
                  Gérer {item.title} dans la Simulation
                </a>
              )}
            </li>
          ))}
      </ul>
      <LiveMessage
        message={
          simulation.mutationStatus === "error" ? simulation.message : ""
        }
        isError
      />
    </>
  );
};
