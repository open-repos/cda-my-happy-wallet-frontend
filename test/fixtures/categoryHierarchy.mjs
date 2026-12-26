const category = (id, name, icon, parentId = null, emoji = null) => ({
  id,
  name,
  color: null,
  icon,
  parentId,
  emoji,
});

export const transport = category(10, "Transport", "solid:car");
export const fuel = category(18, "Carburant", "solid:gas-pump", 10, "⛽");
const transit = category(19, "Transports en commun", "solid:bus", 10);
const food = category(20, "Alimentation", "solid:utensils");
const existingGroceries = category(3, "Courses", null);
const nestedGroceries = category(21, "Courses", "solid:cart-shopping", 20);

export const categoryPageWithHierarchy = {
  data: [transport, fuel, transit, food, existingGroceries, nestedGroceries],
  meta: { limit: 100, hasNext: false, nextCursor: null },
};

export const categoryExpensePeriod = {
  groupBy: "category",
  from: "2026-10-01",
  to: "2026-10-31",
  currency: "EUR",
  kind: "DEPENSE",
};

const expenseBucket = (key, label, expense, count, visual = {}) => ({
  key,
  label,
  color: null,
  expense,
  income: "0.00",
  net: `-${expense}`,
  count,
  ...visual,
});

export const transportExpenseByParent = {
  ...categoryExpensePeriod,
  categoryLevel: "parent",
  buckets: [
    expenseBucket("10", transport.name, "200.00", 3, {
      icon: transport.icon,
      emoji: transport.emoji,
    }),
  ],
};

export const transportExpenseBySubcategory = {
  ...categoryExpensePeriod,
  categoryLevel: "subcategory",
  parentCategoryId: transport.id,
  buckets: [
    expenseBucket("18", fuel.name, "120.00", 1, {
      icon: fuel.icon,
      emoji: fuel.emoji,
    }),
    expenseBucket("19", transit.name, "50.00", 1, { icon: transit.icon }),
    expenseBucket("direct", "Sans sous-catégorie", "30.00", 1),
  ],
};
