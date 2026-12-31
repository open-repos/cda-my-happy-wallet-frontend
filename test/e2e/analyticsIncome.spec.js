import { expect, test } from "@playwright/test";
import { prepareProtectedPage } from "../visual/fixtures.mjs";
import { transportExpenseByParent } from "../fixtures/categoryHierarchy.mjs";

test("switches a category mosaic to income and keeps filters usable with no income", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-18T10:00:00Z"));
  await prepareProtectedPage(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const income = Promise.withResolvers();
  await page.route(/\/v1\/analytics\/operations/, async (route) => {
    const query = new URL(route.request().url()).searchParams;
    const kind = query.get("kind");
    const monthlyIncome = query.get("from") === "2026-10-01";
    const expense = transportExpenseByParent.buckets[0];
    if (kind === "ENTREE" && monthlyIncome) await income.promise;
    const buckets =
      kind !== "ENTREE"
        ? [expense]
        : monthlyIncome
        ? [{ ...expense, expense: "0.00", income: "240.00", net: "240.00" }]
        : [];
    return route.fulfill({
      json: { data: { ...transportExpenseByParent, kind, buckets } },
    });
  });

  await page.goto("/analyses");
  const mosaic = page.locator(".analytics-chart canvas");
  await expect(mosaic).toBeVisible();
  await page.locator(".analytics__filters summary").click();
  const indicator = page.getByLabel("Indicateur");
  try {
    await indicator.selectOption("income");
    await expect(page.locator(".analytics__state")).toHaveText(
      "Chargement du graphique…"
    );
    await expect(mosaic).toHaveCount(0);
  } finally {
    income.resolve();
  }
  await expect(mosaic).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Entrées par catégorie" })
  ).toContainText("240,00 €");

  const period = page.getByLabel("Période");
  await period.selectOption("3m");
  await expect(page.locator(".analytics__state")).toHaveText(
    "Aucune opération sur cette période."
  );
  await indicator.selectOption("expense");
  await expect(period).toHaveValue("3m");
  await expect(mosaic).toBeVisible();
  await expect(errors).toEqual([]);
});
