// SPDX-License-Identifier: MIT
// A poster's own touches on top of its theme: replaced colours and hidden map layers. Pure module: zero imports,
// shared by the renderer, the studio, Collections and project validation.
// In files and storage: style: { palette: { paper: '#FFFFFF', … }, hidden: ['parks', …] }, each part only if used.

/** What can be recoloured, in the order shown. */
export const HUES = {
  paper: 'Paper', land: 'Land', text: 'Lettering', water: 'Water', parks: 'Parks', main: 'Main streets', side: 'Side streets', accent: 'Route and markers',
};

/** What can be hidden, and the map layers it stands for (LAYERS in js/scene.js). */
export const GROUPS = {
  water: { name: 'Water', layers: ['water'] },
  parks: { name: 'Parks and grass', layers: ['parks'] },
  main: { name: 'Main streets', layers: ['road0', 'road1'] },
  middle: { name: 'Connecting streets', layers: ['road2', 'road3'] },
  side: { name: 'Side streets', layers: ['road4'] },
};

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A typed colour as #RRGGBB, or null. Takes three or six digits, with or without the #. */
export function parseColour(text) {
  const hex = /^\s*#?([0-9a-f]{3}|[0-9a-f]{6})\s*$/i.exec(text)?.[1].toUpperCase();
  return hex ? `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}` : null;
}

/** Check a stored style. Returns { palette, hidden }: palette is null when no colour is replaced.
 *  Anything damaged is left out, or with strict=true throws an Error with a message meant for people. */
export function validateStyle(raw, { strict = false } = {}) {
  const bad = (why) => { if (strict) throw new Error(why); };
  const palette = {}, hidden = [];
  if (raw === undefined || raw === null) return { palette: null, hidden };
  if (!isObject(raw)) bad('Its map style is damaged.');
  const { palette: colours = null, hidden: names = [] } = isObject(raw) ? raw : {};
  if (colours !== null && !isObject(colours)) bad('Its own colours are damaged.');
  else for (const key of Object.keys(HUES)) {
    if (colours === null || !Object.hasOwn(colours, key)) continue;
    if (typeof colours[key] === 'string' && /^#[0-9a-f]{6}$/i.test(colours[key])) palette[key] = colours[key].toUpperCase();
    else bad(`Its colour for ${HUES[key].toLowerCase()} is damaged.`);
  }
  if (!Array.isArray(names) || names.some((n) => typeof n !== 'string' || !Object.hasOwn(GROUPS, n))) bad('Its list of hidden map layers is damaged.');
  if (Array.isArray(names)) hidden.push(...Object.keys(GROUPS).filter((n) => names.includes(n)));
  return { palette: Object.keys(palette).length ? palette : null, hidden };
}

/** The style part of a file, or null when the poster looks just like its theme. */
export function serializeStyle(state) {
  const { palette, hidden } = validateStyle({ palette: state.palette, hidden: state.hidden });
  return palette || hidden.length ? { ...(palette && { palette }), ...(hidden.length && { hidden }) } : null;
}

/** In words, for confirmations and hints: "own colours; hidden: water, side streets", or ''. */
export function styleText({ palette, hidden = [] }) {
  return [palette && 'own colours', hidden.length && `hidden: ${hidden.map((n) => GROUPS[n].name.toLowerCase()).join(', ')}`].filter(Boolean).join('; ');
}

/* ---------- colours ---------- */

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => { const B = parts(b); return `#${parts(a).map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`; };

/** Contrast ratio of two colours, 1 to 21, as WCAG defines it. */
export function contrast(a, b) {
  const [x, y] = [a, b].map((c) => {
    const [r, g, bl] = parts(c).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  });
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The map credit is owed on every poster, so it is never printed fainter than this. */
export const CREDIT_CONTRAST = 4.5;
const plain = (paper) => (contrast('#000000', paper) >= contrast('#FFFFFF', paper) ? '#000000' : '#FFFFFF');

/** A theme with a poster's own colours in it. */
export function recolour(theme, palette) {
  if (!palette) return theme;
  const { paper = theme.bg, land = theme.land, text = theme.text, water = theme.water, parks = theme.park, main, side, accent = theme.accent } = palette;
  let { roads } = theme;
  if (main || side) {
    const a = main || roads[0], z = side || roads[4];
    roads = [a, main || roads[1], mix(a, z, 1 / 3), mix(a, z, 2 / 3), z];
  }
  return { ...theme, bg: paper, land, text, water, park: parks, accent, roads, credit: contrast(text, paper) < CREDIT_CONTRAST ? plain(paper) : text };
}

/** The colours of a theme by the names in HUES. */
export const huesOf = (T) => ({ paper: T.bg, land: T.land || T.bg, text: T.text, water: T.water, parks: T.park, main: T.roads[0], side: T.roads[4], accent: T.accent });
