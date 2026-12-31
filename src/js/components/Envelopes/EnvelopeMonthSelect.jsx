import React from "react";
import { monthName } from "../BudgetCalendar/budgetFormat";

const firstYear = 1970;
const months = Array.from({ length: 12 }, (_, index) => {
  const value = String(index + 1).padStart(2, "0");
  return { value, label: monthName(`2000-${value}`) };
});

export const isSelectableEnvelopeMonth = (value, latest) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "") &&
  value >= `${firstYear}-01` &&
  value <= latest;

export const EnvelopeMonthSelect = ({ value, latest, disabled, onChange }) => {
  const [year, month] = value.split("-");
  const [latestYear, latestMonth] = latest.split("-");
  const years = Array.from(
    { length: Number(latestYear) - firstYear + 1 },
    (_, index) => Number(latestYear) - index
  );
  const availableMonths =
    year === latestYear ? months.slice(0, Number(latestMonth)) : months;

  return (
    <fieldset
      className="envelope-field envelope-month-select"
      disabled={disabled}
    >
      <legend>Mois des enveloppes</legend>
      <div className="envelope-month-select__controls">
        <select
          aria-label="Mois"
          value={month}
          onChange={(event) => onChange(`${year}-${event.target.value}`)}
        >
          {availableMonths.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Année"
          value={year}
          onChange={(event) => {
            const next = `${event.target.value}-${month}`;
            onChange(next > latest ? latest : next);
          }}
        >
          {years.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
};
