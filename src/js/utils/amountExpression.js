import { hundredthsToDecimal, parseHundredths } from "./decimalInput";

export const MAX_AMOUNT_CENTS = 9_999_999_999;
const MAX_EXPRESSION_LENGTH = 160;
const OPERATORS = /([+−×÷*/-])/;

/** Evaluate products and divisions in cents, rounding a half cent upwards. */
export const evaluateAmount = (
  value,
  { min = 0, max = MAX_AMOUNT_CENTS } = {}
) => {
  const text = String(value).trim();
  const expression = OPERATORS.test(text.slice(1)) || /^[+×÷*/]/.test(text);
  let rounded = false;
  const fail = (error) => ({ cents: null, expression, error, rounded: false });
  if (!expression) {
    const cents = parseHundredths(value);
    return {
      cents: cents !== null && cents >= min && cents <= max ? cents : null,
      expression,
      rounded,
      error: "",
    };
  }

  if (text.length > MAX_EXPRESSION_LENGTH)
    return fail("Ce calcul est trop long.");
  const parts = text.split(OPERATORS);
  const operands = parts.filter((_, index) => index % 2 === 0);
  if (!operands.at(-1)?.trim()) return fail("Complétez le calcul.");
  const cents = operands.map((part) => parseHundredths(part));
  if (cents.some((part) => part === null))
    return fail(
      "Saisissez des nombres avec deux décimales au maximum, séparés par +, −, × ou ÷."
    );

  let total = 0n;
  let term = BigInt(cents[0]);
  let subtract = false;
  for (let index = 1; index < cents.length; index += 1) {
    const operator = parts[index * 2 - 1];
    const operand = BigInt(cents[index]);
    const multiply = operator === "*" || operator === "×";
    const divide = operator === "/" || operator === "÷";
    if (multiply || divide) {
      if (divide && operand === 0n)
        return fail("La division par zéro est impossible.");
      const dividend = term * (multiply ? operand : 100n);
      const divisor = multiply ? 100n : operand;
      const remainder = dividend % divisor;
      term = dividend / divisor + (remainder * 2n >= divisor ? 1n : 0n);
      rounded ||= remainder !== 0n;
    } else {
      total += subtract ? -term : term;
      subtract = operator !== "+";
      term = operand;
    }
  }
  total += subtract ? -term : term;
  if (total < 0n) return fail("Le résultat doit être positif ou nul.");
  if (total < BigInt(min))
    return fail(
      min === 1
        ? "Le résultat doit être strictement positif."
        : `Le résultat doit atteindre ${hundredthsToDecimal(min).replace(
            ".",
            ","
          )}.`
    );
  if (total > BigInt(max))
    return fail("Le résultat dépasse le montant autorisé.");
  return { cents: Number(total), expression, error: "", rounded };
};

export const parseAmountCents = (value, options) =>
  evaluateAmount(value, options).cents;

export const normalizeAmount = (value, options) => {
  const cents = parseAmountCents(value, options);
  return cents === null ? null : hundredthsToDecimal(cents);
};
