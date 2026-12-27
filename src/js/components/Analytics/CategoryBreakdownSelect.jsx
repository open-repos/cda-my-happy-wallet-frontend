import React from "react";

/** Un contrôle natif garde son focus quand la répartition change. */
export const CategoryBreakdownSelect = ({
  id,
  parents,
  selectedId,
  onChange,
  className,
}) => (
  <div className={className}>
    <label htmlFor={id}>Catégorie à détailler</label>
    <select
      id={id}
      value={selectedId ?? ""}
      onChange={(event) =>
        onChange(event.target.value === "" ? null : Number(event.target.value))
      }
    >
      <option value="">Toutes les catégories</option>
      {selectedId != null &&
        !parents.some((parent) => parent.id === selectedId) && (
          <option value={selectedId}>Catégorie sélectionnée</option>
        )}
      {parents.map(({ id: parentId, name }) => (
        <option key={parentId} value={parentId}>
          {name}
        </option>
      ))}
    </select>
  </div>
);
