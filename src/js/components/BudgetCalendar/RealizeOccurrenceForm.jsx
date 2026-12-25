import { AmountInput } from "../Fields/AmountInput";
import { ActionButton } from "../Actions/ActionButton";
import { CategorySelect } from "../Categories/CategorySelect";
import { useFormFocus } from "../../hooks/useFormFocus";
import React, { useEffect, useRef, useState } from "react";
import { formatMoney, longDate } from "./budgetFormat";
import {
  normalizeAmount,
  parseAmountCents,
} from "../../utils/amountExpression";

/**
 * Convertit une occurrence en opération réelle. Le sens reste celui de
 * l'événement; titre, montant et date peuvent refléter ce qui a été constaté.
 */
export const RealizeOccurrenceForm = ({
  occurrence,
  categories,
  defaultDate,
  isSaving,
  onCancel,
  onSave,
}) => {
  const [values, setValues] = useState({
    title: occurrence.title,
    amount: occurrence.amount,
    operationDate: defaultDate,
    categoryId: categories[0] ? `${categories[0].id}` : "",
  });
  const [errors, setErrors] = useState({});
  const titleRef = useRef(null);
  useFormFocus(titleRef);
  const update = ({ target }) => {
    setValues((current) => ({
      ...current,
      [target.name]: target.value,
    }));
    setErrors((current) => ({
      ...current,
      [target.name]: undefined,
    }));
  };
  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    const title = values.title.trim();
    if (title.length < 2 || title.length > 50)
      nextErrors.title = "Le titre doit contenir entre 2 et 50 caractères.";
    if (parseAmountCents(values.amount, { min: 1 }) === null)
      nextErrors.amount =
        "Saisissez un montant positif avec deux décimales maximum, par exemple 12,50.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.operationDate))
      nextErrors.operationDate = "Choisissez une date valide.";
    if (!categories.some(({ id }) => `${id}` === values.categoryId))
      nextErrors.categoryId = "Choisissez une catégorie.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    await onSave({
      categoryId: Number(values.categoryId),
      title,
      amount: normalizeAmount(values.amount, { min: 1 }),
      operationDate: values.operationDate,
    });
  };
  const field = (name) => ({
    name,
    value: values[name],
    onChange: update,
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `realize-${name}-error` : undefined,
  });
  return (
    <section
      className="monthly-event-form-panel"
      aria-labelledby="realize-title"
    >
      <div className="monthly-event-form-panel__header">
        <h2 id="realize-title">Convertir en opération</h2>
        <button
          type="button"
          className="monthly-event-icon-button"
          onClick={onCancel}
          disabled={isSaving}
          aria-label="Fermer le formulaire"
        >
          ×
        </button>
      </div>
      <p className="budget-help">
        {occurrence.kind === "ENTREE" ? "Entrée" : "Dépense"} prévue le{" "}
        {longDate(occurrence.occurrenceDate)} :{" "}
        {formatMoney(occurrence.amount, occurrence.currency)}. Ajustez les
        valeurs réellement constatées.
      </p>
      <form className="monthly-event-form" onSubmit={submit} noValidate>
        <label>
          Titre
          <input ref={titleRef} {...field("title")} maxLength={50} />
          {errors.title && <span id="realize-title-error">{errors.title}</span>}
        </label>
        <AmountInput
          label={`Montant (${occurrence.currency})`}
          name="amount"
          value={values.amount}
          onChange={update}
          disabled={isSaving}
          currency={occurrence.currency}
          error={errors.amount}
        />
        <label>
          Date de l’opération
          <input type="date" {...field("operationDate")} />
          {errors.operationDate && (
            <span id="realize-operationDate-error">{errors.operationDate}</span>
          )}
        </label>
        <label>
          Catégorie
          <CategorySelect
            {...field("categoryId")}
            categories={categories}
            disabled={isSaving}
          />
          {errors.categoryId && (
            <span role="alert" id="realize-categoryId-error">
              {errors.categoryId}
            </span>
          )}
        </label>
        <div className="monthly-event-form__actions">
          <ActionButton
            action="cancel"
            type="button"
            className="monthly-event-button monthly-event-button--secondary"
            onClick={onCancel}
            disabled={isSaving}
          >
            Annuler
          </ActionButton>
          <ActionButton
            action="save"
            type="submit"
            className="monthly-event-button"
            disabled={isSaving}
            busy={isSaving}
          >
            Enregistrer l’opération
          </ActionButton>
        </div>
      </form>
    </section>
  );
};
