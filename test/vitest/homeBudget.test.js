import { describe, expect, it } from "vitest";
import {
  categoryPageWithHierarchy,
  transportExpenseByParent,
  transportExpenseBySubcategory,
} from "../fixtures/categoryHierarchy.mjs";
import {
  budgetComparison,
  calculationBreakdown,
  homeExpenseRows,
  goalsProgress,
  periodRemaining,
  theoreticalDailyShare,
  theoreticalToDate,
} from "../../src/js/utils/homeBudget";

const summary = (overrides = {}) => ({
  month: "2026-11",
  base: "905.00",
  realRemaining: "1037.50",
  remainingDays: 12,
  realDailyAllowance: "86.46",
  forecast: {
    forecastRemaining: "767.50",
    prudentDailyAllowance: "63.96",
  },
  ...overrides,
});

describe("periodRemaining", () => {
  it("uses the updated forecast remaining for the month", () => {
    expect(periodRemaining(summary(), "mois")).toEqual({
      amount: "767.50",
      basis: "prudent",
      days: null,
    });
  });

  it("uses the prudent daily allowance for the day", () => {
    expect(periodRemaining(summary(), "jour")).toEqual({
      amount: "63.96",
      basis: "prudent",
      days: 1,
    });
  });

  it("multiplies the prudent allowance by seven days in cents", () => {
    // 6396 centimes × 7 = 44772 centimes.
    expect(periodRemaining(summary(), "semaine")).toEqual({
      amount: "447.72",
      basis: "prudent",
      days: 7,
    });
  });

  it("caps the week to the days left in the month", () => {
    expect(periodRemaining(summary({ remainingDays: 3 }), "semaine")).toEqual({
      amount: "191.88",
      basis: "prudent",
      days: 3,
    });
  });

  it("keeps a negative allowance signed", () => {
    expect(
      periodRemaining(
        summary({ forecast: { prudentDailyAllowance: "-20.05" } }),
        "semaine"
      ).amount
    ).toBe("-140.35");
  });

  it("falls back to the real daily allowance without forecast", () => {
    expect(periodRemaining(summary({ forecast: null }), "jour")).toEqual({
      amount: "86.46",
      basis: "real",
      days: 1,
    });
  });

  it("returns no amount when no day is left", () => {
    expect(
      periodRemaining(
        summary({
          remainingDays: 0,
          realDailyAllowance: null,
          forecast: { prudentDailyAllowance: null },
        }),
        "semaine"
      )
    ).toEqual({ amount: null, basis: "real", days: 0 });
  });
});

describe("budgetComparison", () => {
  it("compares the updated day with the server truncated daily share", () => {
    expect(budgetComparison(summary(), "jour")).toEqual({
      actual: { amount: "63.96", basis: "prudent", days: 1 },
      theoretical: { amount: "30.16", days: 1 },
      difference: "33.80",
      progress: 100,
    });
  });

  it.each([
    ["2025-02", "32.32"],
    ["2024-02", "31.20"],
  ])(
    "truncates the theoretical daily share for %s like the server",
    (month, expected) => {
      expect(theoreticalDailyShare(summary({ month }))).toBe(expected);
    }
  );

  it("uses the same remaining-day bound for the weekly values", () => {
    expect(
      budgetComparison(summary({ remainingDays: 3 }), "semaine")
    ).toMatchObject({
      actual: { amount: "191.88", days: 3 },
      theoretical: { amount: "90.48", days: 3 },
      difference: "101.40",
    });
  });

  it("keeps a negative base truncated toward zero", () => {
    expect(theoreticalDailyShare(summary({ base: "-100.00" }))).toBe("-3.33");
  });

  it("keeps the theoretical month visible without a forecast", () => {
    expect(
      budgetComparison(
        summary({
          forecast: null,
          remainingDays: 0,
          realDailyAllowance: null,
        }),
        "mois"
      )
    ).toMatchObject({
      actual: { amount: "1037.50", basis: "real" },
      theoretical: { amount: "905.00" },
    });
  });
});

describe("theoreticalToDate", () => {
  const october = summary({ month: "2026-10", base: "1200.00" });

  it("accrues the server daily share for each elapsed day", () => {
    expect(theoreticalDailyShare(october)).toBe("38.70");
    expect(theoreticalToDate(october, "2026-10-20")).toEqual({
      amount: "774.00",
      day: 20,
      lastDay: false,
    });
  });

  it("reaches the full base on the last day, as the server does", () => {
    expect(theoreticalToDate(october, "2026-10-30").amount).toBe("1161.00");
    expect(theoreticalToDate(october, "2026-10-31")).toEqual({
      amount: "1200.00",
      day: 31,
      lastDay: true,
    });
  });
});

describe("calculationBreakdown", () => {
  it("uses every server component required to reach the displayed updated amount", () => {
    const rows = calculationBreakdown({
      ...summary(),
      carryIn: "-120.00",
      actualIncome: "20.00",
      actualExpense: "42.50",
      reconciliationAdjustment: "12.50",
      forecast: {
        plannedIncome: "10.00",
        plannedExpense: "100.00",
        goalSavings: "25.00",
        envelopeReserve: "10.00",
        forecastRemaining: "650.00",
        prudentDailyAllowance: "54.17",
      },
    });

    expect(rows.map(({ key, amount }) => [key, amount])).toEqual([
      ["base", "905.00"],
      ["actualIncome", "20.00"],
      ["actualExpense", "-42.50"],
      ["reconciliationAdjustment", "12.50"],
      ["carryIn", "-120.00"],
      ["plannedIncome", "10.00"],
      ["plannedExpense", "-100.00"],
      ["goalSavings", "-25.00"],
      ["envelopeReserve", "-10.00"],
      ["actualized", "650.00"],
    ]);
  });
});

describe("homeExpenseRows", () => {
  it("uses the parent's exact total and the detail's own distribution", () => {
    const categories = categoryPageWithHierarchy.data;
    const overview = homeExpenseRows(transportExpenseByParent, categories);
    expect(overview[0]).toMatchObject({
      id: 10,
      name: "Transport",
      amount: "200.00",
      share: 1,
    });
    const details = homeExpenseRows(transportExpenseBySubcategory, categories);
    expect(details).toMatchObject([
      {
        id: 18,
        name: "Transport › Carburant",
        amount: "120.00",
        emoji: "⛽",
        share: 0.6,
      },
      {
        id: 19,
        name: "Transport › Transports en commun",
        amount: "50.00",
        share: 0.25,
      },
      {
        id: "direct",
        name: "Sans sous-catégorie",
        amount: "30.00",
        share: 0.15,
      },
    ]);
  });

  it("returns an empty list without expenses", () => {
    expect(homeExpenseRows({ groupBy: "category", buckets: [] }, [])).toEqual(
      []
    );
  });
});

describe("goalsProgress", () => {
  const goal = (overrides) => ({
    id: 1,
    title: "Vélo",
    targetAmount: "1200.00",
    savedAmount: "300.00",
    currency: "EUR",
    ...overrides,
  });

  it("aggregates saved and target amounts of the currency", () => {
    expect(
      goalsProgress(
        [
          goal(),
          goal({ id: 2, targetAmount: "800.00", savedAmount: "200.00" }),
          goal({ id: 3, currency: "USD", savedAmount: "1200.00" }),
        ],
        "EUR"
      )
    ).toEqual({
      saved: "500.00",
      target: "2000.00",
      percent: 25,
      goals: [
        {
          id: 1,
          title: "Vélo",
          saved: "300.00",
          target: "1200.00",
          percent: 25,
        },
        {
          id: 2,
          title: "Vélo",
          saved: "200.00",
          target: "800.00",
          percent: 25,
        },
      ],
    });
  });

  it("caps an exceeded goal at 100 percent", () => {
    const progress = goalsProgress([goal({ savedAmount: "1500.00" })], "EUR");
    expect(progress.goals[0].percent).toBe(100);
    expect(progress.percent).toBe(100);
  });

  it("floors the percent so a goal is never shown reached too early", () => {
    expect(
      goalsProgress([goal({ savedAmount: "1199.99" })], "EUR").percent
    ).toBe(99);
  });

  it("returns null without goal in the currency", () => {
    expect(goalsProgress([goal({ currency: "USD" })], "EUR")).toBeNull();
  });
});
