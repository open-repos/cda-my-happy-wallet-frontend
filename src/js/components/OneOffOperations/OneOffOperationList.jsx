import { ActionButton } from "../Actions/ActionButton";
import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPen, faTrash } from "@fortawesome/free-solid-svg-icons";
import { CompactMoneyList } from "../CompactOperations/CompactMoneyList";
import { OneOffInlineEditor } from "./OneOffInlineEditor";
import { formatMoney } from "../BudgetCalendar/budgetFormat";
import { OperationEnvelopeLink } from "../Envelopes/OperationEnvelopeLink";
import { CategoryLabel } from "../Categories/CategoryLabel";
import { categoryPath, indexCategories } from "../../utils/categoryHierarchy";
export const OneOffOperationList = ({
  categories,
  operations,
  onEdit,
  onDelete,
  editingId,
  onSave,
  onCancel,
  onMoreOptions,
  busy = false,
  mutationError,
  sortHeaders,
  filters,
  toolbar,
  refreshing = false,
}) => {
  const byId = indexCategories(categories);
  const rows = operations.map((o) => {
    const category = byId.get(o.categoryId);
    return {
      id: `operation-${o.id}`,
      title: o.title,
      kind: o.type === "ENTREE" ? "income" : "expense",
      amount: formatMoney(o.amount, o.currency),
      date: o.operationDate.split("-").reverse().join("/"),
      category: category && { ...category, name: categoryPath(category, byId) },
      raw: o,
    };
  });
  return (
    <CompactMoneyList
      rows={rows}
      label="Opérations ponctuelles enregistrées"
      sortHeaders={sortHeaders}
      filters={filters}
      toolbar={toolbar}
      busy={refreshing}
      emptyMessage="Aucune opération ne correspond à ces filtres."
      editingId={editingId ? `operation-${editingId}` : null}
      renderEditor={({ raw }) => (
        <OneOffInlineEditor
          operation={raw}
          categories={categories}
          busy={busy}
          onSave={onSave}
          onCancel={onCancel}
          onMoreOptions={onMoreOptions}
          mutationError={mutationError}
        />
      )}
      renderActions={({ raw }) => (
        <div>
          <ActionButton
            action="edit"
            type="button"
            id={`one-off-edit-${raw.id}`}
            className="one-off-button one-off-button--secondary"
            disabled={busy || Boolean(editingId)}
            onClick={(e) => onEdit(raw, e)}
            aria-label={`Modifier ${raw.title}`}
          >
            Modifier
          </ActionButton>
          {onDelete && (
            <ActionButton
              action="delete"
              type="button"
              className="one-off-button one-off-button--secondary inline-icon-action"
              disabled={busy || Boolean(editingId)}
              onClick={(e) => onDelete(raw, e)}
              aria-label={`Supprimer ${raw.title}`}
            >
              Supprimer
            </ActionButton>
          )}
        </div>
      )}
      renderDetails={({ raw, category }) => (
        <>
          <OperationEnvelopeLink operation={raw} />
          <dl>
            <dt>Date</dt>
            <dd>{raw.operationDate.split("-").reverse().join("/")}</dd>
            <dt>Catégorie</dt>
            <dd>
              {category ? (
                <CategoryLabel category={category} />
              ) : (
                "Catégorie indisponible"
              )}
            </dd>
            <dt>Type</dt>
            <dd>{raw.type === "ENTREE" ? "Entrée" : "Dépense"}</dd>
            <dt>Montant</dt>
            <dd>{formatMoney(raw.amount, raw.currency)}</dd>
          </dl>
        </>
      )}
    />
  );
};
