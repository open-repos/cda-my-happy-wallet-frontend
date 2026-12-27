import React from "react";
import { CategoryIconPicker } from "./CategoryIconPicker";
import { CategoryMark } from "./CategoryLabel";
import { validCategoryEmoji } from "../../utils/categoryForm";

const VISUAL_MODES = [
  ["icon", "Icône"],
  ["emoji", "Emoji"],
  ["none", "Sans icône"],
];

export const CategoryVisualFields = ({
  value,
  onChange,
  emojiRef,
  emojiError,
  name,
  color,
}) => (
  <fieldset className="category-visual">
    <legend>Visuel</legend>
    <div className="category-visual__modes">
      {VISUAL_MODES.map(([mode, label]) => (
        <label key={mode} className="category-color-option">
          <input
            type="radio"
            name="categoryVisual"
            value={mode}
            checked={value.mode === mode}
            onChange={() => onChange({ ...value, mode })}
          />
          {label}
        </label>
      ))}
    </div>
    {value.mode === "icon" && (
      <CategoryIconPicker
        value={value.icon}
        showClear={false}
        onChange={(icon) => onChange({ ...value, icon })}
        name={name}
        color={color}
      />
    )}
    {value.mode === "emoji" && (
      <div className="category-form__name">
        <label htmlFor="category-emoji">Saisir ou coller un emoji</label>
        <input
          ref={emojiRef}
          id="category-emoji"
          name="emoji"
          value={value.emoji}
          onChange={(event) =>
            onChange({ ...value, emoji: event.target.value })
          }
          maxLength={64}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(emojiError)}
          aria-describedby={emojiError ? "category-emoji-error" : undefined}
        />
        {emojiError && (
          <span id="category-emoji-error" className="category-form__error">
            {emojiError}
          </span>
        )}
        {validCategoryEmoji(value.emoji) && (
          <span className="category-visual__preview" aria-hidden="true">
            <CategoryMark category={{ emoji: value.emoji }} />{" "}
            {name.trim() || "Nouvelle catégorie"}
          </span>
        )}
      </div>
    )}
  </fieldset>
);
