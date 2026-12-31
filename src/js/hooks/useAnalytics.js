import { useRefreshViews } from "./useRefreshViews";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  analyticsErrorCode,
  analyticsService,
} from "../services/analyticsService";

const loading = { status: "loading", data: null };

/**
 * Charge l'agrégat d'une requête. Une requête refusée localement (`problem`)
 * n'appelle pas l'API; seule la dernière requête lancée met à jour l'état.
 */
export const useAnalytics = (query, problem) => {
  const [result, setResult] = useState(null);
  const latest = useRef(0);
  const key = JSON.stringify(query);

  const load = useCallback(async () => {
    const request = ++latest.current;
    if (problem) {
      setResult(null);
      return true;
    }
    setResult({ key, state: loading });
    try {
      const data = await analyticsService.operations(JSON.parse(key));
      if (request !== latest.current) return;
      setResult({
        key,
        state: {
          status: data.buckets.every((bucket) => bucket.count === 0)
            ? "empty"
            : "success",
          data,
        },
      });
      return true;
    } catch (error) {
      if (request !== latest.current) return;
      setResult({
        key,
        state: {
          status: "error",
          data: null,
          code: analyticsErrorCode(error),
        },
      });
      return false;
    }
  }, [key, problem]);

  useRefreshViews(load);
  useEffect(() => {
    load();
  }, [load]);

  // Les nouveaux filtres sont rendus avant que l'effet lance la requête.
  const state = problem
    ? { status: "invalid", data: null, message: problem }
    : result?.key === key
    ? result.state
    : loading;
  return { ...state, reload: load };
};
