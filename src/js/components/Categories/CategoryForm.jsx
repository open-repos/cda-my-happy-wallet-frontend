import { ConfirmDialog } from "../Forms/ConfirmDialog";
import { ActionButton } from "../Actions/ActionButton";
import { useFormFocus } from "../../hooks/useFormFocus";
import React, { useEffect, useRef, useState } from "react";
import tokens from "../../../../design-tokens/tokens.json";
import {
  CATEGORY_PALETTE,
  toCategoryPayload,
  validateCategory,
} from "../../utils/categoryForm";
import { CategoryVisualFields } from "./CategoryVisualFields";
const NO_COLOR = "none";
const CUSTOM_COLOR = "custom";
const DEFAULT_CUSTOM_COLOR = tokens.primitive.color.neutral700.toLowerCase();
const initialChoice = (color) => {
  if (!color)
    return {
      choice: NO_COLOR,
      customColor: DEFAULT_CUSTOM_COLOR,
    };
  const swatch = CATEGORY_PALETTE.find(
    ({ value }) => value.toUpperCase() === color.toUpperCase()
  );
  return swatch
    ? {
        choice: swatch.value,
        customColor: DEFAULT_CUSTOM_COLOR,
      }
    : {
        choice: CUSTOM_COLOR,
        customColor: color.toLowerCase(),
      };
};
const initialVisual = (category) => ({
  mode: category?.emoji ? "emoji" : category?.icon ? "icon" : "none",
  icon: category?.icon ?? null,
  emoji: category?.emoji ?? "",
});

const selectedColor = ({ choice, customColor }) => {
  if (choice === NO_COLOR) return null;
  return choice === CUSTOM_COLOR ? customColor : choice;
};
export const CategoryForm = ({
  category,
  categories = [],
  isSaving,
  onCancel,
  onDelete,
  deleteError,
  onSave,
}) => {
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState(() => initialChoice(category?.color));
  const [parentId, setParentId] = useState(category?.parentId ?? null);
  const [visual, setVisual] = useState(() => initialVisual(category));
  const [errors, setErrors] = useState({});
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const nameRef = useRef(null);
  const emojiRef = useRef(null);
  const parentRef = useRef(null);
  const hasChildren = Boolean(
    category && categories.some((entry) => entry.parentId === category.id)
  );
  const parents = categories.filter(
    (entry) => entry.parentId == null && entry.id !== category?.id
  );
  useFormFocus(nameRef);
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !isSaving) onCancel();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isSaving, onCancel]);
  const submit = async (event) => {
    event.preventDefault();
    const previousVisual = initialVisual(category);
    const removingVisual =
      visual.mode === "none" && previousVisual.mode !== "none";
    const icon =
      visual.mode === "icon"
        ? visual.icon
        : visual.mode === "emoji"
        ? previousVisual.icon
        : null;
    const emoji = visual.mode === "emoji" ? visual.emoji : null;
    const values = {
      name,
      color: selectedColor(color),
      icon:
        category && !removingVisual && icon === previousVisual.icon
          ? undefined
          : icon,
      parentId:
        parentId === (category?.parentId ?? null) ? undefined : parentId,
      emoji:
        !removingVisual && emoji === (category?.emoji ?? null)
          ? undefined
          : emoji,
    };
    const validationErrors = validateCategory(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      // Le message, relié par `aria-describedby`, est lu avec le champ.
      if (validationErrors.name) nameRef.current?.focus();
      else if (validationErrors.emoji) emojiRef.current?.focus();
      return;
    }
    const result = await onSave(toCategoryPayload(values));
    if (result?.code === "CATEGORY_NAME_CONFLICT") {
      setErrors({
        name: "Une catégorie porte déjà ce nom.",
      });
      nameRef.current?.focus();
    }
    if (result?.code === "INVALID_CATEGORY_EMOJI") {
      setErrors({ emoji: "Saisissez un seul emoji complet." });
      emojiRef.current?.focus();
    }
    if (result?.code === "INVALID_CATEGORY_PARENT") {
      setErrors({
        parentId: "Choisissez une catégorie principale disponible.",
      });
      parentRef.current?.focus();
    }
  };
  const describedBy = (field) =>
    errors[field] ? `category-${field}-error` : undefined;
  return (
    <section
      className="one-off-form-panel"
      aria-labelledby="category-form-title"
    >
      <div className="one-off-form-panel__header">
        <h2 id="category-form-title">
          {category ? "Modifier la catégorie" : "Ajouter une catégorie"}
        </h2>
        <button
          type="button"
          className="one-off-icon-button"
          onClick={onCancel}
          disabled={isSaving}
          aria-label="Fermer le formulaire"
        >
          ×
        </button>
      </div>
      <form className="category-form" onSubmit={submit} noValidate>
        <div className="category-form__name">
          <label htmlFor="category-name">Nom</label>
          <input
            ref={nameRef}
            id="category-name"
            name="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({
                ...current,
                name: undefined,
              }));
            }}
            maxLength={50}
            autoComplete="off"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy("name")}
          />
          {errors.name && (
            <span id="category-name-error" className="category-form__error">
              {errors.name}
            </span>
          )}
        </div>
        <div className="category-form__name">
          <label htmlFor="category-parent">Catégorie parente</label>
          <select
            ref={parentRef}
            id="category-parent"
            value={parentId ?? ""}
            onChange={(event) => {
              setParentId(
                event.target.value === "" ? null : Number(event.target.value)
              );
              setErrors((current) => ({ ...current, parentId: undefined }));
            }}
            disabled={hasChildren || isSaving}
            aria-invalid={Boolean(errors.parentId)}
            aria-describedby={
              hasChildren ? "category-parent-help" : describedBy("parentId")
            }
          >
            <option value="">Aucune — catégorie principale</option>
            {parents.map((parent) => (
              <option key={parent.id} value={parent.id}>
                {parent.name}
              </option>
            ))}
          </select>
          {hasChildren && (
            <small id="category-parent-help">
              Cette catégorie contient des sous-catégories.
            </small>
          )}
          {errors.parentId && (
            <span id="category-parentId-error" className="category-form__error">
              {errors.parentId}
            </span>
          )}
        </div>
        <fieldset
          className="category-colors"
          aria-describedby={describedBy("color")}
        >
          <legend>Couleur</legend>
          <label className="category-color-option">
            <input
              type="radio"
              name="categoryColor"
              value={NO_COLOR}
              checked={color.choice === NO_COLOR}
              onChange={() =>
                setColor((current) => ({
                  ...current,
                  choice: NO_COLOR,
                }))
              }
            />
            <span
              className="category-swatch category-swatch--none"
              aria-hidden="true"
            />
            Sans couleur
          </label>
          {CATEGORY_PALETTE.map((swatch) => (
            <label key={swatch.value} className="category-color-option">
              <input
                type="radio"
                name="categoryColor"
                value={swatch.value}
                checked={color.choice === swatch.value}
                onChange={() =>
                  setColor((current) => ({
                    ...current,
                    choice: swatch.value,
                  }))
                }
              />
              <span
                className="category-swatch"
                style={{
                  backgroundColor: swatch.value,
                }}
                aria-hidden="true"
              />
              {swatch.label}
            </label>
          ))}
          <label className="category-color-option">
            <input
              type="radio"
              name="categoryColor"
              value={CUSTOM_COLOR}
              checked={color.choice === CUSTOM_COLOR}
              onChange={() =>
                setColor((current) => ({
                  ...current,
                  choice: CUSTOM_COLOR,
                }))
              }
            />
            <span
              className="category-swatch"
              style={{
                backgroundColor: color.customColor,
              }}
              aria-hidden="true"
            />
            Autre couleur
          </label>
          {color.choice === CUSTOM_COLOR && (
            <label className="category-form__custom">
              Couleur personnalisée
              <input
                type="color"
                value={color.customColor}
                onChange={(event) =>
                  setColor((current) => ({
                    ...current,
                    customColor: event.target.value,
                  }))
                }
              />
            </label>
          )}
          {errors.color && (
            <span id="category-color-error" className="category-form__error">
              {errors.color}
            </span>
          )}
        </fieldset>
        <CategoryVisualFields
          value={visual}
          onChange={(value) => {
            setVisual(value);
            setErrors((current) => ({ ...current, emoji: undefined }));
          }}
          emojiRef={emojiRef}
          emojiError={errors.emoji}
          name={name}
          color={selectedColor(color)}
        />
        <div className="one-off-form__actions">
          {category && (
            <ActionButton
              action="delete"
              type="button"
              className="one-off-button one-off-button--danger"
              onClick={() => setIsConfirmingDelete(true)}
              disabled={isSaving}
              variant="danger"
            >
              Supprimer
            </ActionButton>
          )}
          {category && isConfirmingDelete && (
            <ConfirmDialog
              label={`Supprimer « ${category.name} » ?`}
              busy={isSaving}
              error={deleteError}
              onCancel={() => setIsConfirmingDelete(false)}
            >
              <div className="one-off-delete-confirmation">
                <span>Supprimer « {category.name} » ?</span>
                <ActionButton
                  action="cancel"
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  disabled={isSaving}
                >
                  Annuler
                </ActionButton>
                <ActionButton
                  action="delete"
                  type="button"
                  onClick={onDelete}
                  disabled={isSaving}
                >
                  Oui, supprimer
                </ActionButton>
              </div>
            </ConfirmDialog>
          )}
          <ActionButton
            action="cancel"
            type="button"
            className="one-off-button one-off-button--secondary"
            onClick={onCancel}
            disabled={isSaving}
          >
            Annuler
          </ActionButton>
          <ActionButton
            action="save"
            type="submit"
            className="one-off-button"
            disabled={isSaving}
            busy={isSaving}
          >
            {isSaving ? "Enregistrement…" : "Enregistrer"}
          </ActionButton>
        </div>
      </form>
    </section>
  );
};
