import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useVisualViewport } from "../../hooks/useViewportBounds";
import { evaluateAmount } from "../../utils/amountExpression";
import { hundredthsToDecimal } from "../../utils/decimalInput";
import "../../../css/AmountInput.css";

const operators = [
  ["+", "Additionner"],
  ["−", "Soustraire"],
  ["×", "Multiplier"],
  ["÷", "Diviser"],
  ["=", "Appliquer le résultat"],
];

export const AmountInput = ({
  id,
  label,
  value,
  onChange,
  currency = "EUR",
  showCurrency = false,
  min = 1,
  max,
  error,
  ...props
}) => {
  const generated = useId();
  const fieldId = id ?? generated;
  const feedbackId = `${fieldId}-calculation`;
  const errorId = `${fieldId}-error`;
  const input = useRef(null);
  const control = useRef(null);
  const [engaged, setEngaged] = useState(false);
  const [applied, setApplied] = useState(null);
  const viewport = useVisualViewport(engaged);
  const docked =
    engaged && viewport.keyboard && !props.readOnly && !props.disabled;
  const caret = useRef(null);
  const calculation = evaluateAmount(value, { min, max });
  const hasResult = calculation.expression && calculation.cents !== null;
  const canApply = hasResult && !props.disabled && !props.readOnly;
  const appliedResult = applied?.value === value ? applied : null;
  const fallbackError = calculation.error ? "" : error;
  const currencyCode = currency?.trim().toUpperCase();
  const validCurrency = /^[A-Z]{3}$/.test(currencyCode);
  const formatted =
    (hasResult || appliedResult) && calculation.cents !== null
      ? new Intl.NumberFormat("fr-FR", {
          ...(validCurrency
            ? { style: "currency", currency: currencyCode }
            : {}),
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(calculation.cents / 100)
      : "";
  const feedback =
    calculation.error ||
    (hasResult
      ? calculation.rounded
        ? `≈ ${formatted} (arrondi)`
        : `= ${formatted}`
      : "");
  const appliedAnnouncement = appliedResult ? `Résultat ${formatted}.` : "";

  useEffect(() => {
    if (
      !viewport.keyboard &&
      !control.current?.contains(document.activeElement)
    )
      setEngaged(false);
  }, [viewport.keyboard]);

  useEffect(() => {
    if (!engaged) return undefined;
    const switchField = (event) => {
      if (
        !control.current?.contains(event.target) &&
        event.target.matches(
          "input, textarea, select, [contenteditable], [role=combobox]"
        )
      )
        setEngaged(false);
    };
    document.addEventListener("focusin", switchField);
    return () => document.removeEventListener("focusin", switchField);
  }, [engaged]);

  useLayoutEffect(() => {
    if (caret.current === null) return;
    input.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  const insert = (operator) => {
    const field = input.current;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const next = `${field.value.slice(0, start)}${operator}${field.value.slice(
      end
    )}`;
    field.focus({ preventScroll: true });
    const selection = start + operator.length;
    if (next === field.value) {
      field.setSelectionRange(selection, selection);
      return;
    }
    caret.current = selection;
    setApplied(null);
    onChange({ target: { name: field.name, value: next } });
  };

  const apply = () => {
    if (!canApply) return;
    const field = input.current;
    const next = hundredthsToDecimal(calculation.cents).replace(".", ",");
    field.focus({ preventScroll: true });
    caret.current = next.length;
    setApplied({ value: next, rounded: calculation.rounded });
    onChange({ target: { name: field.name, value: next } });
  };

  return (
    <span
      className="amount-input"
      ref={control}
      onFocus={() => setEngaged(true)}
      onBlur={(event) => {
        // Hold the toolbar through a form action while the keyboard retracts.
        if (
          !viewport.keyboard &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setEngaged(false);
      }}
    >
      {label && <label htmlFor={fieldId}>{label}</label>}
      <span className="amount-input__row">
        <input
          {...props}
          id={fieldId}
          ref={input}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(event) => {
            setApplied(null);
            onChange(event);
          }}
          onKeyDown={(event) => {
            props.onKeyDown?.(event);
            if (
              event.defaultPrevented ||
              event.nativeEvent.isComposing ||
              event.key !== "="
            )
              return;
            event.preventDefault();
            apply();
          }}
          aria-invalid={Boolean(
            calculation.error || fallbackError || props["aria-invalid"]
          )}
          aria-describedby={
            [
              props["aria-describedby"],
              (feedback || appliedResult?.rounded) && feedbackId,
              fallbackError && errorId,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        {showCurrency && <span aria-hidden="true">{currency}</span>}
      </span>
      {!props.readOnly && (
        <span
          className={`amount-input__operators${
            docked ? " amount-input__operators--docked" : ""
          }`}
          style={
            docked
              ? {
                  "--amount-keyboard-edge": `${
                    viewport.top + viewport.height
                  }px`,
                }
              : undefined
          }
          role="group"
          aria-label="Opérateurs de calcul"
        >
          {operators.map(([operator, action]) => (
            <button
              type="button"
              key={operator}
              aria-label={action}
              disabled={props.disabled || (operator === "=" && !canApply)}
              // Keep focus on the input without cancelling the click that
              // WebKit synthesizes from a touch.
              onMouseDown={(event) => {
                if (document.activeElement === input.current)
                  event.preventDefault();
              }}
              onClick={operator === "=" ? apply : () => insert(operator)}
            >
              {operator}
            </button>
          ))}
        </span>
      )}
      <span
        id={feedbackId}
        role="status"
        aria-atomic="true"
        className={
          appliedResult && !appliedResult.rounded
            ? "sr-only"
            : calculation.error
            ? "amount-input__error"
            : "amount-input__result"
        }
      >
        {appliedResult?.rounded ? (
          <>
            <span className="sr-only">{appliedAnnouncement}</span>
            Arrondi au centime.
          </>
        ) : (
          feedback || appliedAnnouncement
        )}
      </span>
      {fallbackError && (
        <span className="amount-input__error" id={errorId}>
          {fallbackError}
        </span>
      )}
    </span>
  );
};
