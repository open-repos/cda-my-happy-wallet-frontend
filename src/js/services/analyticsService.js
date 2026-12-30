import { apiPrivate } from "../../utils/axiosHelper";

const amount = /^-?(0|[1-9]\d{0,11})\.\d{2}$/;
const isAmount = (value) => typeof value === "string" && amount.test(value);
const isOptionalText = (value) => value === null || typeof value === "string";
const isColor = (value) =>
  value === null ||
  (typeof value === "string" && /^#[0-9A-F]{6}$/i.test(value));

const invalid = () => {
  throw new Error("Invalid analytics response");
};

const parseTotals = (totals) => {
  if (
    typeof totals?.key !== "string" ||
    !isOptionalText(totals.label) ||
    !isColor(totals.color) ||
    (totals.icon !== undefined && !isOptionalText(totals.icon)) ||
    (totals.emoji !== undefined && !isOptionalText(totals.emoji)) ||
    ![totals.income, totals.expense, totals.net].every(isAmount) ||
    !Number.isInteger(totals.count) ||
    totals.count < 0
  ) {
    invalid();
  }
  return {
    key: totals.key,
    label: totals.label,
    color: totals.color,
    income: totals.income,
    expense: totals.expense,
    net: totals.net,
    count: totals.count,
    ...(totals.icon === undefined ? {} : { icon: totals.icon }),
    ...(totals.emoji === undefined ? {} : { emoji: totals.emoji }),
  };
};

const parseBucket = (bucket) => ({
  ...parseTotals(bucket),
  ...(bucket.series === undefined
    ? {}
    : Array.isArray(bucket.series)
    ? { series: bucket.series.map(parseTotals) }
    : invalid()),
});

/** Agrégat `GET /v1/analytics/operations`; au plus 500 points. */
export const parseAnalytics = (data) => {
  if (
    !/^[A-Z]{3}$/.test(data?.currency || "") ||
    typeof data?.groupBy !== "string" ||
    !Array.isArray(data?.buckets) ||
    data.buckets.length > 500 ||
    (data.categoryLevel !== undefined &&
      (data.groupBy !== "category" ||
        !["parent", "subcategory"].includes(data.categoryLevel))) ||
    (data.categoryLevel === "subcategory"
      ? !Number.isInteger(data.parentCategoryId) || data.parentCategoryId <= 0
      : data.parentCategoryId !== undefined)
  ) {
    invalid();
  }
  return {
    currency: data.currency,
    from: data.from,
    to: data.to,
    groupBy: data.groupBy,
    splitBy: data.splitBy ?? null,
    kind: data.kind ?? null,
    ...(data.categoryLevel === undefined
      ? {}
      : { categoryLevel: data.categoryLevel }),
    ...(data.parentCategoryId === undefined
      ? {}
      : { parentCategoryId: data.parentCategoryId }),
    buckets: data.buckets.map(parseBucket),
  };
};

const KNOWN_CODES = new Set([
  "ANALYTICS_RANGE_TOO_LARGE",
  "ANALYTICS_QUERY_INVALID",
]);

/** Code métier stable de `error.details.code`, ou `null`. */
export const analyticsErrorCode = (error) => {
  const code = error?.response?.data?.error?.details?.code;
  if (error?.response?.status === 404) return "ANALYTICS_PARENT_NOT_FOUND";
  return KNOWN_CODES.has(code) ? code : null;
};

export const analyticsService = {
  async operations(query, { signal } = {}) {
    const response = await apiPrivate.get("/analytics/operations", {
      params: query,
      withCredentials: true,
      ...(signal ? { signal } : {}),
    });
    return parseAnalytics(response.data?.data);
  },
};
