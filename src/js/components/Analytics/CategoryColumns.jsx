import React, { useEffect, useMemo, useState } from "react";
import { CategoryMark } from "../Categories/CategoryLabel";
import { formatMoney } from "../BudgetCalendar/budgetFormat";
import { analyticsService } from "../../services/analyticsService";
import { toApiQuery } from "../../utils/analyticsExplorer";

const isId = (key) => /^[1-9]\d*$/.test(key);
const part = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const centsOf = (entry, metric) => Math.round(Number(entry[metric]) * 100);

export const CategoryColumns = ({ data, state, categories, onOpen }) => {
  const { metric } = state;
  const query = JSON.stringify(toApiQuery(state));
  const signature = JSON.stringify(
    data.buckets.map(({ key, expense, income }) => [key, expense, income])
  );
  const [results, setResults] = useState(null);
  const [retry, setRetry] = useState(0);
  const [scale, setScale] = useState("money");
  const [selection, setSelection] = useState(null);

  const parentsWithChildren = useMemo(
    () => new Set([...categories.values()].map(({ parentId }) => parentId)),
    [categories]
  );
  const request = JSON.stringify(
    data.buckets
      .filter(
        ({ key }) =>
          isId(key) &&
          (parentsWithChildren.has(Number(key)) || !categories.has(Number(key)))
      )
      .map(({ key }) => key)
  );
  const identity = query + signature + request;
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const keys = JSON.parse(request);
        const base = JSON.parse(query);
        const breakdown = new Map();
        for (let index = 0; index < keys.length && active; index += 4) {
          await Promise.all(
            keys.slice(index, index + 4).map(async (key) => {
              const detail = await analyticsService.operations(
                {
                  ...base,
                  categoryLevel: "subcategory",
                  parentCategoryId: Number(key),
                },
                { signal: controller.signal }
              );
              breakdown.set(key, detail.buckets);
            })
          );
        }
        if (active) setResults({ identity, breakdown });
      } catch {
        if (active) setResults({ identity, error: true });
        controller.abort();
      }
    };
    load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [identity, query, request, retry]);

  if (results?.identity !== identity)
    return <p role="status">Chargement des sous-catégories…</p>;
  if (results.error)
    return (
      <div role="alert">
        <p>Impossible de charger la répartition des sous-catégories.</p>
        <button
          type="button"
          className="analytics__button"
          onClick={() => {
            setResults(null);
            setRetry((count) => count + 1);
          }}
        >
          Réessayer les colonnes
        </button>
      </div>
    );

  const groups = data.buckets
    .filter((parent) => centsOf(parent, metric) > 0)
    .map((parent) => {
      const total = centsOf(parent, metric);
      const segments = (
        results.breakdown.get(parent.key) ?? [
          {
            ...parent,
            key: "_direct",
            label: isId(parent.key) ? "Sans sous-catégorie" : parent.label,
            emoji: null,
            icon: "solid:tag",
          },
        ]
      ).filter((entry) => centsOf(entry, metric) > 0);
      return {
        parent,
        total,
        segments,
        consistent:
          segments.reduce((sum, entry) => sum + centsOf(entry, metric), 0) ===
          total,
      };
    });
  if (!groups.length) return <p>Aucun montant pour cette période.</p>;
  if (groups.some(({ consistent }) => !consistent))
    return (
      <p role="status">
        Les totaux ont changé pendant le chargement. Actualisez le graphique
        pour comparer les sous-catégories.
      </p>
    );
  const max = Math.max(...groups.map(({ total }) => total));
  const money = (entry) => formatMoney(entry[metric], data.currency);
  const marked = (entry) => ({
    ...categories.get(Number(entry.key)),
    ...entry,
    name: entry.label ?? categories.get(Number(entry.key))?.name,
  });
  const matches = (parent, entry) =>
    selection?.identity === identity &&
    selection.parent === parent.key &&
    selection.entry === entry.key;
  const choose = (parent, entry) =>
    setSelection(
      matches(parent, entry)
        ? null
        : {
            identity,
            parent: parent.key,
            entry: entry.key,
          }
    );
  const detail =
    selection?.identity === identity
      ? groups.find(({ parent }) => parent.key === selection.parent)
      : null;
  const item = detail?.segments.find(({ key }) => key === selection.entry);
  return (
    <>
      <label className="analytics-field analytics-stack__scale">
        Échelle des colonnes
        <select
          value={scale}
          onChange={(event) => setScale(event.target.value)}
        >
          <option value="money">Montants ({data.currency})</option>
          <option value="percent">Parts (100 %)</option>
        </select>
      </label>
      <div
        className="analytics-stack"
        role="group"
        aria-label="Répartition par sous-catégorie"
      >
        <div
          className="analytics-stack__grid"
          style={{ "--columns": groups.length }}
        >
          {groups.map(({ parent, total, segments }) => (
            <div className="analytics-stack__group" key={parent.key}>
              <div className="analytics-stack__plot">
                <div
                  className="analytics-stack__bar"
                  style={{
                    height:
                      scale === "percent" ? "100%" : `${(100 * total) / max}%`,
                  }}
                >
                  {segments.map((entry, index) => {
                    const share = centsOf(entry, metric) / total;
                    const visibleHeight =
                      centsOf(entry, metric) /
                      (scale === "percent" ? total : max);
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        style={{
                          flexGrow: centsOf(entry, metric),
                          "--segment-color":
                            entry.color ??
                            parent.color ??
                            "var(--ds-color-data-income)",
                          "--segment-tint": `${28 + (index % 5) * 11}%`,
                        }}
                        aria-label={`${
                          entry.label ?? "Sans catégorie"
                        }, ${money(entry)}, ${part.format(share)} de ${
                          parent.label ?? "Sans catégorie"
                        }`}
                        aria-pressed={matches(parent, entry)}
                        onClick={() => choose(parent, entry)}
                      >
                        {visibleHeight >= 0.08 && (
                          <CategoryMark
                            category={{ ...marked(entry), color: null }}
                            size="0.85rem"
                          />
                        )}
                        {visibleHeight >= 0.105 && <span>{money(entry)}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
              <strong>
                <CategoryMark category={marked(parent)} size="0.9rem" />{" "}
                {parent.label ?? "Sans catégorie"}
              </strong>
              <span>{money(parent)}</span>
            </div>
          ))}
        </div>
      </div>
      {item && (
        <div className="analytics-stack__detail" role="status">
          <CategoryMark category={marked(item)} /> <strong>{item.label}</strong>{" "}
          · {money(item)} · {part.format(centsOf(item, metric) / detail.total)}{" "}
          de {detail.parent.label}
          {isId(detail.parent.key) && (
            <button
              className="analytics__button"
              type="button"
              onClick={() => onOpen(Number(detail.parent.key))}
            >
              Voir les sous-catégories
            </button>
          )}
        </div>
      )}
      <details>
        <summary>Données des colonnes</summary>
        <ul className="analytics-stack__values">
          {groups.map(({ parent, total, segments }) => (
            <li key={parent.key}>
              <strong>
                <CategoryMark category={marked(parent)} />{" "}
                {parent.label ?? "Sans catégorie"} · {money(parent)}
              </strong>
              <ul>
                {segments.map((entry) => (
                  <li key={entry.key}>
                    <CategoryMark category={marked(entry)} />{" "}
                    {entry.label ?? "Sans catégorie"} · {money(entry)} ·{" "}
                    {part.format(centsOf(entry, metric) / total)}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
};
