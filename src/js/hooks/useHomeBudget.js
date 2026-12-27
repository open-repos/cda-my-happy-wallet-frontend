import { useRefreshViews } from "./useRefreshViews";
import { useCallback, useEffect, useRef, useState } from "react";
import { budgetService } from "../services/budgetService";
import { analyticsService } from "../services/analyticsService";
import { goalsService } from "../services/goalsService";
import { oneOffOperationsService } from "../services/oneOffOperationsService";
import { monthEnd } from "./useBudgetCalendar";
import { goalsProgress, homeExpenseRows } from "../utils/homeBudget";
import { categoryLevelParams } from "../utils/analyticsExplorer";
import { useSimulation } from "../components/Simulation/SimulationContext";

export const HOME_CURRENCY = "EUR";

/** Mois civil courant `YYYY-MM`, aligné sur l'horloge `Europe/Paris` du backend. */
export const currentParisMonth = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
  }).format(now);

/**
 * Charge une section indépendante : son échec n'empêche pas l'affichage des
 * autres blocs de l'accueil.
 */
const useSection = (load, loadingKey) => {
  const [state, setState] = useState({ status: "loading", data: null });
  const latestRequest = useRef(0);

  // Seule la dernière requête lancée peut mettre à jour l'état du bloc.
  const reload = useCallback(async () => {
    const request = ++latestRequest.current;
    setState({ status: "loading", data: null, loader: load });
    try {
      const data = await load();
      if (request === latestRequest.current) {
        setState({ status: "success", data, loader: load });
      }
      return true;
    } catch {
      if (request === latestRequest.current) {
        setState({ status: "error", data: null, loader: load });
      }
      return false;
    }
  }, [load]);

  useRefreshViews(reload);
  useEffect(() => {
    reload();
    return () => {
      latestRequest.current += 1;
    };
  }, [reload]);

  return {
    ...(state.loader === load ? state : { status: "loading", data: null }),
    reload,
    loadingKey,
  };
};

/** Répartition des dépenses du mois ou du parent sélectionné. */
export const useHomeCategoryExpenses = (month = currentParisMonth()) => {
  const [parentCategoryId, setParentCategoryId] = useState(null);
  const loadExpenses = useCallback(async () => {
    const [data, categories] = await Promise.all([
      analyticsService.operations({
        from: `${month}-01`,
        to: monthEnd(month),
        currency: HOME_CURRENCY,
        groupBy: "category",
        kind: "DEPENSE",
        ...categoryLevelParams(parentCategoryId),
      }),
      oneOffOperationsService.listAllCategories(),
    ]);
    return {
      rows: homeExpenseRows(data, categories),
      parents: categories.filter((category) => category.parentId == null),
    };
  }, [month, parentCategoryId]);

  const section = useSection(
    loadExpenses,
    `${month}:${HOME_CURRENCY}:${parentCategoryId ?? "parent"}`
  );
  return {
    ...section,
    data: section.data?.rows ?? null,
    parents: section.data?.parents ?? [],
    parentCategoryId,
    setParentCategoryId,
  };
};

/** Synthèse du mois courant, dépenses par catégorie et progression des objectifs. */
export const useHomeBudget = (month = currentParisMonth()) => {
  const { scenario, revision } = useSimulation();
  const loadSummary = useCallback(
    () =>
      budgetService.getSummary(
        month,
        HOME_CURRENCY,
        ...(scenario === "simulation" ? [scenario] : [])
      ),
    [month, scenario, revision]
  );
  const loadGoals = useCallback(
    async () => goalsProgress(await goalsService.listAllGoals(), HOME_CURRENCY),
    []
  );

  return {
    month,
    // Clés de vue indépendantes des callbacks et de revision : une
    // invalidation recharge le même bloc ; mois/scénario changent sa vue.
    summary: useSection(loadSummary, `${month}:${HOME_CURRENCY}:${scenario}`),
    expenses: useHomeCategoryExpenses(month),
    goals: useSection(loadGoals, HOME_CURRENCY),
  };
};
