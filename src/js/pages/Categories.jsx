import { MutationMessage } from "../components/Notifications/MutationMessage";
import { ActionButton } from "../components/Actions/ActionButton";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LiveMessage } from "../components/LiveMessage";
import { useAnnouncesLoading } from "../hooks/useAnnouncesLoading";
import { CategoryForm } from "../components/Categories/CategoryForm";
import { ConfirmDialog } from "../components/Forms/ConfirmDialog";
import { CategoryMark } from "../components/Categories/CategoryLabel";
import { useCategories } from "../hooks/useCategories";
import { foldText } from "../utils/filterOptions";
import {
  categoriesInTreeOrder,
  categoryPath,
  indexCategories,
} from "../utils/categoryHierarchy";
import "../../css/Operations.css";
import "../../css/Categories.css";

function Categories() {
  const [editedCategory, setEditedCategory] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [query, setQuery] = useState("");
  const state = useCategories();
  const byId = useMemo(
    () => indexCategories(state.categories),
    [state.categories]
  );
  const categories = useMemo(
    () => categoriesInTreeOrder(state.categories, byId),
    [state.categories, byId]
  );
  // Une seule liste sans filtre : les commandes ne changent pas sa clé.
  const announcesLoading = useAnnouncesLoading(state.status, "categories");
  const isError = state.status === "error" || state.mutationStatus === "error";
  const addButtonRef = useRef(null);
  const triggerRef = useRef(null);
  const wasOpen = useRef(false);

  // À la fermeture, le focus revient au bouton qui a ouvert le formulaire, ou
  // à « Ajouter une catégorie » si cette ligne a disparu.
  useEffect(() => {
    if (wasOpen.current && !isFormOpen) {
      const target = triggerRef.current?.isConnected
        ? triggerRef.current
        : addButtonRef.current;
      target?.focus();
    }
    wasOpen.current = isFormOpen;
  }, [isFormOpen]);

  // Le bouton cliqué, pas `document.activeElement` : Safari ne donne pas le
  // focus à un bouton cliqué à la souris.
  const open = (category, trigger) => {
    triggerRef.current = trigger;
    setEditedCategory(category);
    setIsFormOpen(true);
  };
  const openCreate = (event) => open(null, event.currentTarget);
  const openEdit = (category, event) => open(category, event.currentTarget);
  const closeForm = () => {
    if (state.mutationStatus !== "loading") {
      setIsFormOpen(false);
      setEditedCategory(null);
    }
  };
  const save = async (category) => {
    const result = await state.saveCategory(
      editedCategory?.id ?? null,
      category
    );
    // Une catégorie disparue entre-temps : la liste est rechargée, le
    // formulaire n'a plus d'objet.
    if (result.ok || result.code === "CATEGORY_NOT_FOUND") closeForm();
    return result;
  };
  const remove = async (category) => {
    if (!category) return;
    const result = await state.deleteCategory(category.id);
    if (result.ok || result.code === "CATEGORY_NOT_FOUND") {
      if (pendingDelete) {
        setPendingDelete(null);
        requestAnimationFrame(() => addButtonRef.current?.focus());
      } else closeForm();
    }
  };
  const visible = categories.filter((category) =>
    foldText(categoryPath(category, byId)).includes(foldText(query.trim()))
  );

  return (
    <main className="operations-container categories-container">
      <header className="one-off-header">
        <div>
          <p className="one-off-eyebrow">Budget du quotidien</p>
          <h1>Catégories d’opérations</h1>
          <p>
            Nommez et colorez les catégories qui classent vos entrées et vos
            dépenses.{" "}
            <Link className="one-off-header-link" to="/operations">
              Voir les opérations
            </Link>
          </p>
        </div>
        <ActionButton
          action="add"
          ref={addButtonRef}
          type="button"
          className="one-off-button"
          onClick={openCreate}
          disabled={state.status !== "success"}
        >
          Ajouter une catégorie
        </ActionButton>
      </header>
      <MutationMessage
        success={state.mutationStatus === "success"}
        message={state.message}
        isError={isError}
        className="one-off-message"
        errorClassName="one-off-message--error"
      />
      {isFormOpen && (
        <CategoryForm
          key={editedCategory?.id || "new"}
          category={editedCategory}
          categories={state.categories}
          isSaving={state.mutationStatus === "loading"}
          onCancel={closeForm}
          onSave={save}
          onDelete={() => remove(editedCategory)}
          deleteError={state.mutationStatus === "error" ? state.message : ""}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          label={`Supprimer « ${categoryPath(pendingDelete, byId)} » ?`}
          busy={state.mutationStatus === "loading"}
          error={state.mutationStatus === "error" ? state.message : ""}
          onCancel={() => setPendingDelete(null)}
        >
          <p>Supprimer « {categoryPath(pendingDelete, byId)} » ?</p>
          <ActionButton action="cancel" onClick={() => setPendingDelete(null)}>
            Annuler
          </ActionButton>
          <ActionButton
            action="delete"
            onClick={() => remove(pendingDelete)}
            disabled={state.mutationStatus === "loading"}
          >
            Oui, supprimer
          </ActionButton>
        </ConfirmDialog>
      )}
      {/* Chargement annoncé par une région live toujours montée (#164). */}
      <LiveMessage
        message={announcesLoading ? "Chargement des catégories…" : ""}
        visible={false}
      />
      {state.status === "loading" && (
        <section className="one-off-state">
          <span className="one-off-loader" aria-hidden="true" />
          <h2 aria-hidden="true">Chargement des catégories…</h2>
        </section>
      )}
      {state.status === "error" && (
        <section className="one-off-state">
          <h2>Les catégories sont momentanément indisponibles</h2>
          <p>Vos données restent inchangées.</p>
          <button
            type="button"
            className="one-off-button"
            onClick={state.retry}
          >
            Réessayer
          </button>
        </section>
      )}
      {state.status === "success" && state.categories.length === 0 && (
        <section className="one-off-state one-off-state--empty">
          <h2>Pas encore de catégorie</h2>
          <p>Créez une catégorie pour classer vos opérations.</p>
          <button type="button" className="one-off-button" onClick={openCreate}>
            Créer ma première catégorie
          </button>
        </section>
      )}
      {state.status === "success" && state.categories.length > 0 && (
        <section
          className="one-off-list-section"
          aria-labelledby="categories-list-title"
        >
          <div className="one-off-list-section__heading">
            <h2 id="categories-list-title">Vos catégories</h2>
            <span>
              {state.categories.length} catégorie
              {state.categories.length > 1 ? "s" : ""}
            </span>
          </div>
          <label className="category-form__name">
            Rechercher dans les catégories
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {!visible.length && <p role="status">Aucune catégorie trouvée.</p>}
          <ul
            className="categories-list"
            aria-labelledby="categories-list-title"
          >
            {visible.map((category) => (
              <li
                key={category.id}
                className={`categories-list__item${
                  byId.has(category.parentId)
                    ? " categories-list__item--child"
                    : ""
                }`}
              >
                <CategoryMark category={category} />
                <span className="categories-list__name">
                  {categoryPath(category, byId)}
                  <span className="categories-list__hint">
                    {byId.has(category.parentId)
                      ? "Sous-catégorie"
                      : "Principale"}
                    {!category.color && (
                      <>
                        {" "}
                        · <span>Sans couleur</span>
                      </>
                    )}
                  </span>
                </span>
                <ActionButton
                  action="edit"
                  iconOnly
                  type="button"
                  className="one-off-button one-off-button--secondary"
                  onClick={(event) => openEdit(category, event)}
                  aria-label={`Modifier ${categoryPath(category, byId)}`}
                >
                  Modifier
                </ActionButton>
                <ActionButton
                  action="delete"
                  iconOnly
                  aria-label={`Supprimer ${categoryPath(category, byId)}`}
                  onClick={() => setPendingDelete(category)}
                  disabled={state.mutationStatus === "loading"}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

export default Categories;
