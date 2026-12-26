import tokens from "../../../design-tokens/tokens.json";

const color = tokens.primitive.color;

/**
 * Couleurs proposées aux catégories : primitives du design system, dont la
 * valeur est stockée telle quelle par l'API (elle ne suit pas le thème).
 */
export const CATEGORY_PALETTE = [
  { label: "Vert", value: color.green800 },
  { label: "Bleu", value: color.blue600 },
  { label: "Corail", value: color.coral500 },
  { label: "Orange", value: color.orange400 },
  { label: "Moutarde", value: color.yellow800 },
  { label: "Rouge", value: color.red700 },
  { label: "Kaki", value: color.green700 },
  { label: "Ardoise", value: color.neutral700 },
];

const HEX_COLOR = /^#[0-9A-F]{6}$/i;

// Les moteurs récents exposent l'ensemble Unicode RGI, y compris les drapeaux
// et les séquences composées. Sur les moteurs plus anciens, l'API valide la
// séquence complète après le contrôle minimal du champ.
const emojiSequence = (() => {
  try {
    return new RegExp("^\\p{RGI_Emoji}$", "v");
  } catch {
    return null;
  }
})();

const graphemes =
  !emojiSequence && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

export const validCategoryEmoji = (value) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 64 &&
  (emojiSequence
    ? emojiSequence.exec(value)?.[0] === value
    : /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(value) &&
      (graphemes === null || [...graphemes.segment(value)].length === 1));

export const validateCategory = ({ name, color: value, emoji }) => {
  const errors = {};
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 50) {
    errors.name = "Le nom doit contenir entre 2 et 50 caractères.";
  }
  if (value && !HEX_COLOR.test(value)) {
    errors.color = "Choisissez une couleur au format #RRGGBB.";
  }
  if (emoji != null && !validCategoryEmoji(emoji)) {
    errors.emoji = "Saisissez un seul emoji complet.";
  }
  return errors;
};

/** Les champs omis conservent leur valeur existante lors d'une modification. */
export const toCategoryPayload = ({
  name,
  color: value,
  icon,
  parentId,
  emoji,
}) => ({
  name: name.trim(),
  color: value ? value.toUpperCase() : null,
  ...(icon === undefined ? {} : { icon }),
  ...(parentId === undefined ? {} : { parentId }),
  ...(emoji === undefined ? {} : { emoji }),
});
