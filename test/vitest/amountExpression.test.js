import { describe, expect, it } from "vitest";
import {
  evaluateAmount,
  normalizeAmount,
  parseAmountCents,
} from "../../src/js/utils/amountExpression";

describe("amount calculations", () => {
  it.each([
    ["12,50 + 30 − 4,20", 3830, false],
    ["2 + 3 × 4", 1400, false],
    ["2 + 4*3", 1400, false],
    ["20 ÷ 4 × 3", 1500, false],
    ["3 × 1,25", 375, false],
    ["0,01 × 0,50", 1, true],
    ["12,50 × 0", 0, false],
    ["1 200 ÷ 12", 10000, false],
    ["100 / 3", 3333, true],
    ["0,01 / 2", 1, true],
    ["4 + 30 ÷ 3 / 2 − 1", 800, false],
    ["3 ÷ 1,5", 200, false],
    ["1\u202f200 + 1\u00a0000", 220000, false],
    ["2 − 10 + 9", 100, false],
    ["9 999 999 999 + 0,01 − 9 999 999 999", 1, false],
  ])("evaluates %s in cents", (value, cents, rounded) => {
    expect(evaluateAmount(value)).toMatchObject({
      cents,
      rounded,
      error: "",
      expression: true,
    });
  });

  it.each([
    ["10 ÷ 0", /zéro/],
    ["12 + ", /Complétez/],
    ["2 + 5.555", /décimales/],
    ["2 + 4^3", /nombres/],
    ["5 ×", /Complétez/],
    ["99 999 999 × 2", /dépasse/],
    ["5 − 10", /positif/],
    ["99 999 999,99 + 0,01", /dépasse/],
  ])("refuses %s", (value, error) => {
    expect(evaluateAmount(value)).toMatchObject({
      cents: null,
      error: expect.stringMatching(error),
    });
  });

  it("keeps the existing decimal syntax and the form-specific minimum", () => {
    expect(normalizeAmount("1 200,5")).toBe("1200.50");
    expect(normalizeAmount("1 20")).toBeNull();
    expect(normalizeAmount("1e3")).toBeNull();
    expect(parseAmountCents("5 − 5", { min: 0 })).toBe(0);
    expect(evaluateAmount("5 − 5", { min: 1 }).error).toMatch(
      /strictement positif/
    );
    expect(evaluateAmount("1 / 2", { min: 100 }).error).toMatch(/1,00/);
  });
});
