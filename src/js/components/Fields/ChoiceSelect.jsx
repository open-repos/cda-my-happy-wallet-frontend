import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useAnchoredPopup } from "../../hooks/useAnchoredPopup";
import { foldText as fold } from "../../utils/filterOptions";
import "../../../css/ChoiceSelect.css";

/** Icon listbox, kept inside the parent dialog's DOM/focus scope.
 * Values follow the existing form event API; choosing never submits a form.
 */
export const ChoiceSelect = ({
  id,
  name,
  form,
  options,
  renderOption = (option) => option.label,
  searchLabel,
  value,
  onChange,
  disabled = false,
  "aria-label": label,
  "aria-invalid": invalid = false,
  "aria-describedby": describedBy,
}) => {
  const generated = useId();
  const controlId = id || `choice-${generated}`;
  const listId = `${controlId}-list`;
  const root = useRef(null),
    trigger = useRef(null),
    list = useRef(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const prefix = useRef({ text: "", time: 0 });
  const selected = Math.max(
    0,
    options.findIndex((c) => String(c.value) === String(value ?? ""))
  );
  const needle = fold(query.trim());
  const visible = needle
    ? options.filter(
        ({ label }) =>
          fold(label)
            .split(/\s+|›/)
            .some((term) => term.startsWith(needle)) ||
          fold(label).includes(needle)
      )
    : options;
  const close = (restore = false) => {
    setOpen(false);
    setQuery("");
    if (restore) trigger.current?.focus();
  };
  const show = () => {
    if (!disabled) {
      setActive(selected);
      setOpen(true);
    }
  };
  const choose = (index) => {
    if (disabled || !visible[index]) return;
    const next = String(visible[index].value);
    onChange({
      target: { name, value: next },
      currentTarget: { name, value: next },
    });
    close(true);
  };
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  const placement = useAnchoredPopup({
    open,
    anchor: trigger,
    root,
    onDismiss: () => close(),
  });
  useLayoutEffect(() => {
    // The first open render has no viewport bounds yet. Re-scroll once the
    // measured width/height are applied, including after a keyboard resize.
    if (open)
      list.current?.children[active]?.scrollIntoView?.({
        block: "nearest",
        inline: "nearest",
      });
  }, [open, active, placement.maxHeight, placement.width]);
  const keyboard = (e) => {
    if (disabled) return;
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key === "Tab") {
      if (!searchLabel) close();
      return;
    }
    if (
      e.target.tagName === "INPUT" &&
      !["ArrowDown", "ArrowUp", "Enter"].includes(e.key)
    )
      return;
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      if (!open) {
        show();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        choose(active);
        return;
      }
      if (!visible.length) return;
      setActive((index) =>
        e.key === "Home"
          ? 0
          : e.key === "End"
          ? visible.length - 1
          : (index + (e.key === "ArrowDown" ? 1 : -1) + visible.length) %
            visible.length
      );
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const now = Date.now();
      prefix.current = {
        text:
          (now - prefix.current.time < 700 ? prefix.current.text : "") +
          e.key.toLocaleLowerCase("fr"),
        time: now,
      };
      const index = options.findIndex((c) =>
        c.label.toLocaleLowerCase("fr").startsWith(prefix.current.text)
      );
      if (!open) setOpen(true);
      if (index >= 0) setActive(index);
    }
  };
  return (
    <span
      ref={root}
      className="choice-select"
      onKeyDown={keyboard}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <input
        type="hidden"
        name={name}
        value={value ?? ""}
        form={form}
        disabled={disabled}
      />
      <button
        ref={trigger}
        id={controlId}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && visible[active] ? `${listId}-option-${active}` : undefined
        }
        aria-invalid={invalid}
        aria-describedby={[`${controlId}-value`, describedBy]
          .filter(Boolean)
          .join(" ")}
        disabled={disabled}
        className="choice-select__trigger"
        onClick={() => (open ? close() : show())}
      >
        <span id={`${controlId}-value`} className="choice-select__content">
          {renderOption(options[selected])}
        </span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <span className="choice-select__list" style={placement}>
          {searchLabel && (
            <input
              type="search"
              className="choice-select__search"
              aria-label={searchLabel}
              aria-controls={listId}
              placeholder={searchLabel}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
            />
          )}
          <span
            ref={list}
            id={listId}
            role="listbox"
            aria-label={label}
            className="choice-select__options"
          >
            {visible.map((category, index) => (
              <span
                key={category.value}
                id={`${listId}-option-${index}`}
                role="option"
                aria-selected={category === options[selected]}
                data-child={category.child || undefined}
                className={`choice-select__option${
                  index === active ? " choice-select__option--active" : ""
                }`}
                onPointerDown={(e) => {
                  if (
                    e.pointerType === "mouse" ||
                    e.currentTarget
                      .closest(".choice-select__list")
                      ?.contains(document.activeElement)
                  )
                    e.preventDefault();
                }}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  choose(index);
                }}
              >
                <span className="choice-select__content">
                  {renderOption(category)}
                </span>
                <span aria-hidden="true">
                  {category === options[selected] ? "✓" : ""}
                </span>
              </span>
            ))}
          </span>
          {!visible.length && (
            <span className="choice-select__empty" role="status">
              Aucune catégorie trouvée.
            </span>
          )}
        </span>
      )}
    </span>
  );
};
