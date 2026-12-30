import React from "react";
import { ChoiceSelect } from "../Fields/ChoiceSelect";
import { CategoryLabel } from "./CategoryLabel";
import {
  categoriesInTreeOrder,
  categoryPath,
  indexCategories,
} from "../../utils/categoryHierarchy";

const order = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

/** Domain adapter: existing category records and form change-event contract. */
export const CategorySelect = ({
  categories,
  value,
  currentCategory,
  placeholder = "Choisir une catégorie",
  ...props
}) => {
  const byId = indexCategories(categories);
  const choices = [
    { id: "", name: placeholder },
    ...categoriesInTreeOrder(
      [...categories].sort((a, b) => order.compare(a.name, b.name)),
      byId
    ),
  ];
  if (
    value !== "" &&
    value != null &&
    !choices.some((category) => String(category.id) === String(value))
  )
    choices.push({
      id: value,
      name: "Catégorie indisponible",
      ...currentCategory,
    });
  return (
    <ChoiceSelect
      name="categoryId"
      aria-label="Catégorie"
      searchLabel="Rechercher une catégorie"
      {...props}
      value={value}
      options={choices.map((category) => {
        const label = categoryPath(category, byId);
        return {
          value: String(category.id),
          label,
          child: byId.has(category.parentId),
          category: { ...category, name: label },
        };
      })}
      renderOption={({ category }) => <CategoryLabel category={category} />}
    />
  );
};
