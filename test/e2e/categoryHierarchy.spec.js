import { expect, test } from "@playwright/test";
import { prepareProtectedPage } from "../visual/fixtures.mjs";
import {
  categoryPageWithHierarchy,
  fuel,
  transport,
  transportExpenseByParent,
  transportExpenseBySubcategory,
} from "../fixtures/categoryHierarchy.mjs";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  locale: "fr-FR",
  timezoneId: "Europe/Paris",
  reducedMotion: "reduce",
});

const base = /\/v1\/operation-categories(?:\/\d+)?(?:\?.*)?$/;
const fixedCollections =
  /\/v1\/operations-fixes\/(charges|revenus)\/?(?:\?.*)?$/;

const noHorizontalOverflow = async (page) => {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(391);
};

const capture = async (page, name, section) => {
  await page.evaluate(() => document.fonts.ready);
  await noHorizontalOverflow(page);
  const path = test.info().outputPath(name);
  if (section) {
    await section.screenshot({
      path,
      style: ".atelier-mobile-header, .quick-add-fab { visibility: hidden }",
    });
  } else {
    await page.screenshot({ path });
  }
};

test("edits a nested category with a composed emoji at iPhone width", async ({
  page,
}) => {
  await prepareProtectedPage(page);
  let rows = categoryPageWithHierarchy.data.map((category) => ({
    ...category,
  }));
  let changes;
  await page.route(base, (route) => {
    if (route.request().method() === "PUT") {
      changes = route.request().postDataJSON();
      const saved = { ...fuel, ...changes };
      rows = rows.map((row) => (row.id === fuel.id ? saved : row));
      return route.fulfill({ json: { data: saved } });
    }
    return route.fulfill({
      json: { data: rows, meta: categoryPageWithHierarchy.meta },
    });
  });
  await page.goto("/categories");
  await expect(
    page.getByRole("button", { name: "Modifier Courses", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Modifier Alimentation › Courses" })
  ).toBeVisible();
  const edit = page.getByRole("button", {
    name: "Modifier Transport › Carburant",
  });
  await edit.click();
  const emoji = page.getByLabel("Saisir ou coller un emoji");
  await expect(emoji).toHaveValue("⛽");
  await expect(page.getByLabel("Catégorie parente")).toHaveValue(
    String(transport.id)
  );

  await emoji.fill("👩🏽‍⚕️");
  await expect(page.locator(".category-visual__preview")).toContainText("👩🏽‍⚕️");
  await capture(page, "categorie-emoji-390.png");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(edit.locator("..").locator(".category-emoji")).toHaveText("👩🏽‍⚕️");
  expect(changes).toEqual({ name: "Carburant", color: null, emoji: "👩🏽‍⚕️" });
  await edit.click();
  await expect(emoji).toHaveValue("👩🏽‍⚕️");
});

test("keeps the operation actions on the same row after a swipe", async ({
  page,
}) => {
  await prepareProtectedPage(page);
  await page.goto("/operations");
  const edit = page.getByRole("button", {
    name: "Modifier Courses",
    exact: true,
  });
  const row = edit.locator("xpath=ancestor::tr");
  const title = row.getByRole("button", { name: "Courses", exact: true });
  const box = await title.boundingBox();
  const x = box.x + box.width - 6,
    y = box.y + box.height / 2;
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (const distance of [16, 32, 48, 64]) {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x - distance, y }],
    });
  }
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(row).toHaveAttribute("data-swipe-open", "true");
  await expect(edit).toBeVisible();
  await expect(
    row.getByRole("button", { name: "Supprimer Courses", exact: true })
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("searches the category hierarchy in the operation editor", async ({
  page,
}) => {
  await prepareProtectedPage(page);
  await page.route(base, (route) =>
    route.fulfill({ json: categoryPageWithHierarchy })
  );
  await page.goto("/operations");
  await page
    .getByRole("button", { name: "Modifier Courses", exact: true })
    .tap();
  const picker = page.getByRole("combobox", { name: "Catégorie", exact: true });
  await picker.tap();
  await page
    .getByRole("searchbox", { name: "Rechercher une catégorie" })
    .fill("cou");
  const suggestions = page.getByRole("listbox", { name: "Catégorie" });
  await expect(suggestions.getByRole("option")).toHaveCount(2);
  const nested = suggestions.getByRole("option", {
    name: "Alimentation › Courses",
    exact: true,
  });
  await expect(nested).toHaveAttribute("data-child", "true");
  await nested.tap();
  await expect(picker).toContainText("Alimentation › Courses");
  await expect(suggestions).toBeHidden();
});

test("shares the Transport breakdown between Home and Analytics", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-18T10:00:00Z"));
  await prepareProtectedPage(page);
  await page.route(base, (route) =>
    route.fulfill({ json: categoryPageWithHierarchy })
  );
  const fixedReads = new Set();
  const fixedOperations = Promise.withResolvers();
  await page.route(fixedCollections, async (route) => {
    fixedReads.add(new URL(route.request().url()).pathname);
    await fixedOperations.promise;
    await route.fallback();
  });

  const queries = [];
  await page.route(/\/v1\/analytics\/operations/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    queries.push(Object.fromEntries(params));
    const data =
      params.get("categoryLevel") === "subcategory"
        ? transportExpenseBySubcategory
        : transportExpenseByParent;
    const kind = params.get("kind");
    return route.fulfill({
      json: {
        data: {
          ...data,
          from: params.get("from"),
          to: params.get("to"),
          kind,
          buckets:
            kind === "ENTREE"
              ? data.buckets.map((bucket) => ({
                  ...bucket,
                  expense: "0.00",
                  income: bucket.expense,
                  net: bucket.expense,
                }))
              : data.buckets,
        },
      },
    });
  });

  await page.goto("/home");
  const homeSelect = page.getByLabel("Catégorie à détailler");
  try {
    await expect.poll(() => fixedReads.size).toBe(2);
    await expect(homeSelect).toHaveCount(0);
  } finally {
    fixedOperations.resolve();
  }
  const homeList = page.getByRole("list", { name: "Dépenses par catégorie" });
  await expect(homeList).toContainText("Transport : 200,00 €");
  await page.getByText("Secteurs", { exact: true }).click();
  await homeSelect.focus();
  await homeSelect.press("t");
  await expect(homeSelect).toHaveValue(String(transport.id));
  await expect(homeList).toContainText("Transport › Carburant : 120,00 €");
  await expect(homeList).toContainText("Sans sous-catégorie : 30,00 €");
  await expect(page.getByRole("radio", { name: "Secteurs" })).toBeChecked();
  await expect(page.locator(".home-chart canvas")).toBeVisible();
  await capture(
    page,
    "accueil-transport-390.png",
    page.getByRole("article", { name: "Mes dépenses du mois par catégories" })
  );
  await homeSelect.selectOption("");
  await expect(homeList).toContainText("Transport : 200,00 €");

  await page.goto("/analyses?metric=expense&groupBy=category&chart=pie");
  const table = page.getByRole("table", { name: "Dépenses par catégorie" });
  await expect(table).toContainText("200,00 €");
  const analysisSelect = page.getByLabel("Catégorie à détailler");
  const canvas = page.locator(".analytics-chart canvas").first();
  await expect(canvas).toBeVisible();
  const plot = await canvas.boundingBox();
  await canvas.tap({
    position: { x: plot.width / 2 + 32, y: plot.height / 2 },
  });
  await expect(analysisSelect).toHaveValue(String(transport.id));
  const fuelRow = table.getByRole("row", { name: /Transport › Carburant/ });
  await expect(fuelRow).toContainText("120,00 €");
  await expect(fuelRow).toContainText("60 %");
  await expect(fuelRow.locator(".category-emoji")).toHaveAttribute(
    "aria-hidden",
    "true"
  );
  await expect(
    table.getByRole("row", { name: /Transports en commun/ })
  ).toContainText("50,00 €");
  await expect(
    table.getByRole("row", { name: /Sans sous-catégorie/ })
  ).toContainText("30,00 €");
  await expect(page.locator(".analytics-chart canvas")).toBeVisible();
  await capture(
    page,
    "analyses-transport-390.png",
    page.locator(".analytics__result")
  );

  await page.getByLabel("Période").selectOption("3m");
  await expect
    .poll(() => queries.at(-1))
    .toMatchObject({
      from: "2026-08-01",
      to: "2026-10-31",
      kind: "DEPENSE",
      parentCategoryId: "10",
      categoryLevel: "subcategory",
    });
  await page.locator(".analytics__filters summary").click();
  await page.getByLabel("Indicateur").selectOption("income");
  await expect
    .poll(() => queries.at(-1))
    .toMatchObject({
      from: "2026-08-01",
      kind: "ENTREE",
      parentCategoryId: "10",
    });
  await expect(page.getByLabel("Type de graphique")).toHaveValue("pie");
  const incomeTable = page.getByRole("table", {
    name: "Entrées par catégorie",
  });
  await expect(
    incomeTable.getByRole("row", { name: /Transport › Carburant/ })
  ).toContainText("120,00 €");
  await analysisSelect.selectOption("");
  await expect
    .poll(() => queries.at(-1))
    .toMatchObject({
      from: "2026-08-01",
      kind: "ENTREE",
      categoryLevel: "parent",
    });
  expect(queries.at(-1)).not.toHaveProperty("parentCategoryId");
  await expect(incomeTable).toContainText("200,00 €");
  await page.getByLabel("Indicateur").selectOption("expense");
  await page.getByLabel("Type de graphique").selectOption("stacked");
  const columns = page.getByRole("group", {
    name: "Répartition par sous-catégorie",
  });
  const segment = columns.getByRole("button", {
    name: /Carburant, 120,00.*60.*Transport/,
  });
  await expect(segment).toBeVisible();
  await segment.press("Enter");
  await expect(page.locator(".analytics-stack__detail")).toContainText(
    "60 % de Transport"
  );
  await page
    .getByRole("button", { name: "Voir les sous-catégories", exact: true })
    .click();
  const back = page.getByRole("button", { name: "Vue globale" });
  const backBox = await back.boundingBox();
  const selectBox = await analysisSelect.boundingBox();
  expect(
    Math.abs(backBox.y + backBox.height - selectBox.y - selectBox.height)
  ).toBeLessThan(2);
  await back.click();
  await expect(page.getByLabel("Type de graphique")).toHaveValue("stacked");
  await expect(page.getByLabel("Période")).toHaveValue("3m");
  await expect(columns).toBeVisible();
});

for (const status of [200, 503]) {
  test(`keeps expense categories available without fixed operations (HTTP ${status})`, async ({
    page,
  }) => {
    await prepareProtectedPage(page);
    await page.route(fixedCollections, (route) =>
      route.fulfill({ status, json: { data: [] } })
    );
    await page.goto("/home");
    const expenses = page.getByRole("list", { name: "Dépenses par catégorie" });
    await expect(expenses).toContainText("Alimentation");
    await expect(page.getByLabel("Catégorie à détailler")).toHaveValue("");
  });
}
