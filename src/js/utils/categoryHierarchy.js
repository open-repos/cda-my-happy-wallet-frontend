export const indexCategories = (categories) =>
  new Map(categories.map((category) => [category.id, category]));

export const categoryPath = (category, byId) => {
  const parent = byId.get(category.parentId);
  return parent ? `${parent.name} › ${category.name}` : category.name;
};

export const categoriesInTreeOrder = (categories, byId) => {
  const children = new Map();
  const roots = [];
  for (const category of categories) {
    if (category.parentId == null || !byId.has(category.parentId)) {
      roots.push(category);
    } else {
      const siblings = children.get(category.parentId) ?? [];
      siblings.push(category);
      children.set(category.parentId, siblings);
    }
  }
  return roots.flatMap((category) => [
    category,
    ...(children.get(category.id) ?? []),
  ]);
};
