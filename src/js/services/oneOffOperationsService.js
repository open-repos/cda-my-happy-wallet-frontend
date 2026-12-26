import { parseAcknowledgedWrite } from "../utils/acknowledgedWrite";
import { apiPrivate } from "../../utils/axiosHelper";

export const OPERATIONS_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 100;
const CATEGORIES_PAGE_LIMIT = MAX_PAGE_LIMIT;

const isPaginationMeta = (meta) =>
  Number.isInteger(meta?.limit) &&
  typeof meta?.hasNext === "boolean" &&
  (typeof meta?.nextCursor === "string" || meta?.nextCursor === null);

const parseCollectionPage = (payload, parseItem) => {
  if (
    !Array.isArray(payload?.data) ||
    !isPaginationMeta(payload?.meta) ||
    (payload.meta.hasNext && !payload.meta.nextCursor)
  ) {
    throw new Error("Invalid collection response");
  }

  return {
    data: payload.data.map(parseItem),
    meta: payload.meta,
  };
};

export const parseOperation = (operation) => {
  if (
    !Number.isInteger(operation?.id) ||
    operation.id <= 0 ||
    typeof operation?.title !== "string" ||
    operation.title.length < 2 ||
    operation.title.length > 50 ||
    typeof operation?.amount !== "string" ||
    !/^(0|[1-9]\d{0,7})(?:\.\d{2})$/.test(operation.amount) ||
    typeof operation?.currency !== "string" ||
    !/^[A-Z]{3}$/.test(operation.currency) ||
    !["DEPENSE", "ENTREE"].includes(operation?.type) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(operation?.operationDate) ||
    !Number.isInteger(operation?.categoryId) ||
    operation.categoryId <= 0
  ) {
    throw new Error("Invalid operation response");
  }
  return {
    id: operation.id,
    title: operation.title,
    amount: operation.amount,
    currency: operation.currency,
    type: operation.type,
    operationDate: operation.operationDate,
    categoryId: operation.categoryId,
  };
};

export const parseCategory = (category) => {
  if (
    !Number.isInteger(category?.id) ||
    category.id <= 0 ||
    typeof category?.name !== "string" ||
    category.name.length < 2 ||
    category.name.length > 50 ||
    (category?.color !== null && !/^#[0-9A-F]{6}$/i.test(category?.color)) ||
    (category.fixedKind != null &&
      !["CHARGE", "REVENU"].includes(category.fixedKind)) ||
    (category.parentId != null &&
      (!Number.isInteger(category.parentId) || category.parentId <= 0)) ||
    (category.emoji != null &&
      (typeof category.emoji !== "string" || category.emoji.length === 0)) ||
    // `icon` (#84) : absent d'une API plus ancienne, sinon `style:nom`.
    (category.icon != null &&
      !/^(solid|regular):[a-z0-9-]+$/.test(category.icon))
  ) {
    throw new Error("Invalid category response");
  }
  return {
    id: category.id,
    name: category.name,
    color: category.color,
    icon: category.icon ?? null,
    ...(category.parentId === undefined ? {} : { parentId: category.parentId }),
    ...(category.emoji === undefined ? {} : { emoji: category.emoji }),
    ...(category.fixedKind == null ? {} : { fixedKind: category.fixedKind }),
  };
};

export const TITLE_SUGGESTIONS_LIMIT = 10;

/** `categoryId=1&categoryId=2`, la forme attendue par l'API (#165). */
const repeatedParams = { indexes: null };

const parseTitleSuggestion = (item) => {
  if (
    typeof item?.title !== "string" ||
    item.title.length === 0 ||
    item.title.length > 50
  ) {
    throw new Error("Invalid title suggestion response");
  }
  return { value: item.title, label: item.title };
};

export const oneOffOperationsService = {
  /**
   * `filter` reprend les paramètres de l'API : `from`, `to` (inclus),
   * `currency`, et depuis #165 `sort`, `order`, `title`, `categoryId`
   * (tableau), `type`, `minAmount` et `maxAmount`, tous facultatifs.
   */
  async listOperations(cursor = null, filter = {}) {
    const response = await apiPrivate.get("/operations", {
      params: {
        ...filter,
        limit: OPERATIONS_PAGE_LIMIT,
        ...(cursor ? { cursor } : {}),
      },
      paramsSerializer: repeatedParams,
      withCredentials: true,
    });
    return parseCollectionPage(response.data, parseOperation);
  },

  /**
   * Source `loadOptions` du `FilterCombobox` (#360) : libellés distincts de
   * l'utilisateur, de A à Z, par pages de 10 (#174).
   */
  async listTitleSuggestions({
    query = "",
    cursor = null,
    limit,
    signal,
  } = {}) {
    const q = query.trim();
    const response = await apiPrivate.get("/operations/suggestions/titles", {
      params: {
        ...(q ? { q } : {}),
        limit: limit ?? TITLE_SUGGESTIONS_LIMIT,
        ...(cursor ? { cursor } : {}),
      },
      signal,
      withCredentials: true,
    });
    return parseCollectionPage(response.data, parseTitleSuggestion);
  },

  /** Toutes les opérations d'une période bornée (par exemple un mois). */
  async listAllOperations(filter) {
    const operations = [];
    const visitedCursors = new Set();
    let cursor = null;

    do {
      const response = await apiPrivate.get("/operations", {
        params: {
          ...filter,
          limit: MAX_PAGE_LIMIT,
          ...(cursor ? { cursor } : {}),
        },
        withCredentials: true,
      });
      const page = parseCollectionPage(response.data, parseOperation);
      operations.push(...page.data);
      cursor = page.meta.hasNext ? page.meta.nextCursor : null;
      if (cursor && visitedCursors.has(cursor)) {
        throw new Error("Repeated operation cursor");
      }
      if (cursor) visitedCursors.add(cursor);
    } while (cursor);

    return operations;
  },

  async listAllCategories() {
    const categories = [];
    const visitedCursors = new Set();
    let cursor = null;

    do {
      const response = await apiPrivate.get("/operation-categories", {
        params: {
          limit: CATEGORIES_PAGE_LIMIT,
          ...(cursor ? { cursor } : {}),
        },
        withCredentials: true,
      });
      const page = parseCollectionPage(response.data, parseCategory);
      categories.push(...page.data);
      cursor = page.meta.hasNext ? page.meta.nextCursor : null;
      if (cursor && visitedCursors.has(cursor)) {
        throw new Error("Repeated category cursor");
      }
      if (cursor) visitedCursors.add(cursor);
    } while (cursor);

    return categories;
  },

  async createOperation(operation) {
    const response = await apiPrivate.post("/operations", operation, {
      withCredentials: true,
    });
    return parseAcknowledgedWrite(parseOperation, response.data?.data);
  },

  async updateOperation(id, operation) {
    const response = await apiPrivate.put(`/operations/${id}`, operation, {
      withCredentials: true,
    });
    return parseAcknowledgedWrite(parseOperation, response.data?.data);
  },

  async deleteOperation(id) {
    await apiPrivate.delete(`/operations/${id}`, { withCredentials: true });
  },
};
