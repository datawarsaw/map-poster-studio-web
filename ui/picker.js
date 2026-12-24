// SPDX-License-Identifier: MIT
// Standalone accessible global place picker & coordinate entry for Map Poster Studio.

let instanceCounter = 0;

const DEFAULT_ATTRIBUTION = Object.freeze({
  prefix: 'Place search © ',
  text: 'OpenStreetMap contributors',
  url: 'https://www.openstreetmap.org/copyright',
  license: 'ODbL 1.0',
  licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
});

const fold = (str) =>
  String(str ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .trim();

const normalizeSymbols = (str) =>
  String(str ?? '')
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u2032\u2018\u2019]/g, "'")
    .replace(/[\u2033\u201C\u201D]/g, '"');

/**
 * Format decimal degrees into a readable coordinate string, e.g. "52.2330° N, 21.0160° E".
 */
export function formatCoordinates(lat, lon, decimals = 4) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return '';
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(decimals)}° ${ns}, ${Math.abs(lon).toFixed(decimals)}° ${ew}`;
}

/**
 * Parse a single latitude or longitude value (decimal, hemisphere-tagged, or DMS/DM).
 * @param {string} raw
 * @param {'lat'|'lon'} axis
 * @returns {{ value: number, hemi: string | null } | null}
 */
export function parseSingleCoordinate(raw, axis) {
  const maxAbs = axis === 'lat' ? 90 : 180;
  const allowedHemi = axis === 'lat' ? /^[NS]$/ : /^[EW]$/;
  let s = normalizeSymbols(raw);
  if (!s) return null;

  let hemi = null;
  const lead = s.match(/^([NSEW])\s*(.+)$/i);
  const trail = s.match(/^(.+?)\s*([NSEW])$/i);
  if (lead && trail) return null;
  if (lead) {
    hemi = lead[1].toUpperCase();
    s = lead[2].trim();
  } else if (trail) {
    hemi = trail[2].toUpperCase();
    s = trail[1].trim();
  }
  if (hemi && !allowedHemi.test(hemi)) return null;

  const hasSign = /^[+-]/.test(s);
  if (hasSign && hemi) return null;

  let value = NaN;

  // Decimal degrees: e.g. -33.8688, +52.233°, 21.0160
  const dec = s.match(/^([+-]?\d+(?:\.\d+)?)\s*°?$/);
  if (dec) {
    value = Number(dec[1]);
  } else {
    // DMS or DM: e.g. 52°13'59.4", 52° 13.5', 52 13 59
    const dms = s.match(
      /^([+-]?)(\d{1,3})\s*(?:°|\s)\s*(\d{1,2}(?:\.\d+)?)\s*(?:'|\s)?(?:\s*(\d{1,2}(?:\.\d+)?)\s*"?)?$/
    );
    if (!dms) return null;
    const sign = dms[1] === '-' ? -1 : 1;
    const deg = Number(dms[2]);
    const min = Number(dms[3]);
    const sec = dms[4] !== undefined ? Number(dms[4]) : 0;
    if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
    if (min < 0 || min >= 60 || sec < 0 || sec >= 60) return null;
    if (dms[4] !== undefined && !Number.isInteger(min)) return null;
    value = sign * (deg + min / 60 + sec / 3600);
  }

  if (!Number.isFinite(value)) return null;
  if (hemi === 'S' || hemi === 'W') value = -Math.abs(value);
  if (hemi === 'N' || hemi === 'E') value = Math.abs(value);
  if (Math.abs(value) > maxAbs) return null;

  return { value: Math.round(value * 1e6) / 1e6, hemi };
}

/**
 * Parse a latitude/longitude pair from a single string.
 * Supports decimal pairs, hemisphere-tagged pairs, DMS/DM, and geo: URIs.
 * @param {string} raw
 * @returns {{ lat: number, lon: number } | null}
 */
export function parseCoordinates(raw) {
  let s = normalizeSymbols(raw);
  if (!s) return null;

  // Support geo:52.2330,21.0160 or geo:52.2330,21.0160;u=10
  if (/^geo:/i.test(s)) {
    s = s.replace(/^geo:/i, '').split(/[;?]/)[0].trim();
  }

  const tryPair = (a, b) => {
    const latA = parseSingleCoordinate(a, 'lat');
    const lonB = parseSingleCoordinate(b, 'lon');
    if (latA && lonB) return { lat: latA.value, lon: lonB.value };

    // If both carry explicit hemispheres in lon, lat order (e.g. "21.01 E, 52.23 N")
    const lonA = parseSingleCoordinate(a, 'lon');
    const latB = parseSingleCoordinate(b, 'lat');
    if (lonA?.hemi && latB?.hemi) return { lat: latB.value, lon: lonA.value };
    return null;
  };

  // 1. Comma or semicolon separated
  if (s.includes(',') || s.includes(';')) {
    const parts = s.split(/\s*[,;]\s*/).filter(Boolean);
    if (parts.length !== 2) return null;
    return tryPair(parts[0], parts[1]);
  }

  // 2. Two hemisphere-terminated tokens: e.g. 52°13'59"N 21°00'58"E or 40.71°N 74.00°W
  const trailPair = s.match(/^(.+?[NSEW])\s+(.+?[NSEW])$/i);
  if (trailPair) {
    const res = tryPair(trailPair[1], trailPair[2]);
    if (res) return res;
  }

  // 3. Two hemisphere-prefixed tokens: e.g. N 52.233 E 21.016
  const leadPair = s.match(/^([NSEW]\s*[^NSEW]+?)\s+([NSEW]\s*[^NSEW]+)$/i);
  if (leadPair) {
    const res = tryPair(leadPair[1], leadPair[2]);
    if (res) return res;
  }

  // 4. Two whitespace-separated decimal numbers: e.g. "52.2330 21.0160"
  const ws = s.split(/\s+/);
  if (ws.length === 2) {
    return tryPair(ws[0], ws[1]);
  }

  return null;
}

function isSafeHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeResult(item) {
  if (!item || typeof item !== 'object') return null;
  const lat = typeof item.lat === 'string' ? Number(item.lat) : item.lat;
  const lonRaw = item.lon !== undefined ? item.lon : item.lng;
  const lon = typeof lonRaw === 'string' ? Number(lonRaw) : lonRaw;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;

  const rawLabel = item.label ?? item.name ?? item.displayName ?? '';
  const label = String(rawLabel).trim() || formatCoordinates(lat, lon);
  const country = String(item.country ?? '').trim();
  const region = String(item.region ?? item.admin ?? item.state ?? item.subtitle ?? item.detail ?? '').trim();
  const type = String(item.type ?? item.category ?? item.kind ?? '').trim();
  const countryCode = String(item.countryCode ?? '').trim().toUpperCase();
  const attribution = item.attribution ?? item.source ?? null;

  const contextParts = [];
  if (region && fold(region) !== fold(label)) contextParts.push(region);
  const regionFold = fold(region);
  const countryFold = fold(country);
  const alreadyHasCountry =
    regionFold === countryFold || regionFold.endsWith(`, ${countryFold}`);
  if (country && countryFold !== fold(label) && !alreadyHasCountry) {
    contextParts.push(country);
  }

  return {
    lat,
    lon,
    label,
    country,
    region,
    type,
    countryCode,
    context: contextParts.join(', '),
    coordsText: formatCoordinates(lat, lon),
    attribution,
  };
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) {
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

function renderAttribution(container, attr) {
  container.replaceChildren();
  const data = attr || DEFAULT_ATTRIBUTION;
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (!trimmed) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    container.textContent = trimmed;
    return;
  }
  if (typeof data !== 'object' || !data.text) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  if (data.prefix) container.append(document.createTextNode(String(data.prefix)));
  if (isSafeHttpUrl(data.url)) {
    container.append(
      el('a', { href: data.url, target: '_blank', rel: 'noopener noreferrer', textContent: String(data.text) })
    );
  } else {
    container.append(document.createTextNode(String(data.text)));
  }
  if (data.license) {
    container.append(document.createTextNode(' · '));
    if (isSafeHttpUrl(data.licenseUrl)) {
      container.append(
        el('a', { href: data.licenseUrl, target: '_blank', rel: 'noopener noreferrer', textContent: String(data.license) })
      );
    } else {
      container.append(document.createTextNode(String(data.license)));
    }
  }
}

/**
 * Mount the accessible responsive global place picker and coordinate entry into `root`.
 *
 * @param {HTMLElement} root
 * @param {{
 *   searchPlaces: (query: string, opts: { signal: AbortSignal }) => Promise<Array<object> | { results: Array<object>, attribution?: string | object }>,
 *   onSelect: (selection: { lat: number, lon: number, label: string, country: string }) => void,
 *   initialPlace?: { lat: number, lon: number, label?: string, country?: string },
 *   attribution?: string | object,
 *   placeholder?: string,
 *   minQueryLength?: number,
 *   debounceMs?: number,
 *   idPrefix?: string,
 * }} options
 */
export function mountPicker(root, options = {}) {
  if (!(root instanceof Element)) {
    throw new TypeError('mountPicker(root, options): root must be a DOM Element.');
  }
  const {
    searchPlaces,
    onSelect,
    initialPlace = null,
    attribution = DEFAULT_ATTRIBUTION,
    placeholder = 'e.g. Paris, Kyoto, or 52.23, 21.01',
    minQueryLength = 2,
    debounceMs = 280,
    idPrefix = `mps-picker-${++instanceCounter}`,
  } = options;

  if (typeof searchPlaces !== 'function') {
    throw new TypeError('mountPicker(root, options): options.searchPlaces must be a function.');
  }
  if (typeof onSelect !== 'function') {
    throw new TypeError('mountPicker(root, options): options.onSelect must be a function.');
  }

  const ids = {
    tabSearch: `${idPrefix}-tab-search`,
    tabCoords: `${idPrefix}-tab-coords`,
    panelSearch: `${idPrefix}-panel-search`,
    panelCoords: `${idPrefix}-panel-coords`,
    query: `${idPrefix}-query`,
    queryHint: `${idPrefix}-query-hint`,
    listbox: `${idPrefix}-listbox`,
    lat: `${idPrefix}-lat`,
    latErr: `${idPrefix}-lat-err`,
    lon: `${idPrefix}-lon`,
    lonErr: `${idPrefix}-lon-err`,
    coordLabel: `${idPrefix}-coord-label`,
    status: `${idPrefix}-status`,
  };

  // Internal state
  let mode = 'search'; // 'search' | 'coords'
  let results = [];
  let activeIndex = -1;
  let lastSearchedQuery = '';
  let lastQueryAttempt = '';
  let debounceTimer = 0;
  let announceTimer = 0;
  let requestSeq = 0;
  let controller = null;
  let destroyed = false;
  let currentSelection = null;
  let latDirty = false;
  let lonDirty = false;
  let baseAttribution = attribution;

  // Build DOM (no nested <form>, CSP-safe, explicit for/id labels)
  const tabSearch = el('button', {
    type: 'button',
    role: 'tab',
    id: ids.tabSearch,
    className: 'mps-picker__tab',
    'aria-selected': 'true',
    'aria-controls': ids.panelSearch,
    tabindex: '0',
    textContent: 'Place search',
  });
  const tabCoords = el('button', {
    type: 'button',
    role: 'tab',
    id: ids.tabCoords,
    className: 'mps-picker__tab',
    'aria-selected': 'false',
    'aria-controls': ids.panelCoords,
    tabindex: '-1',
    textContent: 'Coordinates',
  });
  const tablist = el(
    'div',
    { className: 'mps-picker__tabs', role: 'tablist', 'aria-label': 'Location input mode' },
    [tabSearch, tabCoords]
  );

  // --- Search panel ---
  const queryLabel = el('label', { className: 'mps-picker__label', for: ids.query, textContent: 'Find a place' });
  const queryInput = el('input', {
    id: ids.query,
    className: 'mps-picker__input',
    type: 'search',
    role: 'combobox',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': ids.listbox,
    'aria-describedby': ids.queryHint,
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    enterkeyhint: 'search',
    placeholder,
  });
  const clearBtn = el('button', {
    type: 'button',
    className: 'mps-picker__clear',
    'aria-label': 'Clear search',
    hidden: true,
    textContent: '×',
  });
  const searchBtn = el('button', {
    type: 'button',
    className: 'mps-picker__go',
    textContent: 'Search',
  });
  const inputWrap = el('div', { className: 'mps-picker__input-wrap' }, [queryInput, clearBtn]);
  const searchJoin = el('div', { className: 'mps-picker__join' }, [inputWrap, searchBtn]);
  const queryHint = el('p', {
    id: ids.queryHint,
    className: 'mps-picker__hint',
    textContent: 'Search any city, town, or paste latitude, longitude.',
  });
  const progressBar = el('div', {
    className: 'mps-picker__progress',
    role: 'progressbar',
    'aria-label': 'Searching places',
    hidden: true,
  });
  const listbox = el('ul', {
    id: ids.listbox,
    className: 'mps-picker__list',
    role: 'listbox',
    'aria-label': 'Matching places',
    hidden: true,
  });
  const feedbackBox = el('div', { className: 'mps-picker__feedback', hidden: true });

  const panelSearch = el(
    'div',
    {
      id: ids.panelSearch,
      className: 'mps-picker__panel',
      role: 'tabpanel',
      'aria-labelledby': ids.tabSearch,
    },
    [
      el('div', { className: 'mps-picker__field' }, [queryLabel, searchJoin, queryHint]),
      progressBar,
      listbox,
      feedbackBox,
    ]
  );

  // --- Coordinates panel ---
  const latLabel = el('label', { className: 'mps-picker__label', for: ids.lat, textContent: 'Latitude (-90 to 90)' });
  const latInput = el('input', {
    id: ids.lat,
    className: 'mps-picker__input',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    enterkeyhint: 'next',
    placeholder: 'e.g. 52.2330 or 52°13\'59"N',
    'aria-describedby': ids.latErr,
  });
  const latErr = el('p', { id: ids.latErr, className: 'mps-picker__error', hidden: true });

  const lonLabel = el('label', { className: 'mps-picker__label', for: ids.lon, textContent: 'Longitude (-180 to 180)' });
  const lonInput = el('input', {
    id: ids.lon,
    className: 'mps-picker__input',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    enterkeyhint: 'go',
    placeholder: 'e.g. 21.0160 or 21°00\'58"E',
    'aria-describedby': ids.lonErr,
  });
  const lonErr = el('p', { id: ids.lonErr, className: 'mps-picker__error', hidden: true });

  const coordLabelLbl = el('label', {
    className: 'mps-picker__label',
    for: ids.coordLabel,
    textContent: 'Place label (optional)',
  });
  const coordLabelInput = el('input', {
    id: ids.coordLabel,
    className: 'mps-picker__input',
    type: 'text',
    maxlength: '60',
    autocomplete: 'off',
    enterkeyhint: 'go',
    placeholder: 'e.g. Old Town, Home',
  });

  const applyCoordsBtn = el('button', {
    type: 'button',
    className: 'mps-picker__apply',
    textContent: 'Go to coordinates',
  });

  const panelCoords = el(
    'div',
    {
      id: ids.panelCoords,
      className: 'mps-picker__panel',
      role: 'tabpanel',
      'aria-labelledby': ids.tabCoords,
      hidden: true,
    },
    [
      el('div', { className: 'mps-picker__coord-grid' }, [
        el('div', { className: 'mps-picker__field' }, [latLabel, latInput, latErr]),
        el('div', { className: 'mps-picker__field' }, [lonLabel, lonInput, lonErr]),
      ]),
      el('div', { className: 'mps-picker__field' }, [coordLabelLbl, coordLabelInput]),
      el('div', { className: 'mps-picker__actions' }, [applyCoordsBtn]),
    ]
  );

  // --- Summary, live region & attribution ---
  const selectionBar = el('p', { className: 'mps-picker__selected', hidden: true });
  const statusRegion = el('p', {
    id: ids.status,
    className: 'mps-picker__status',
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true',
  });
  const attributionEl = el('p', { className: 'mps-picker__attribution' });

  const wrapper = el('div', { className: 'mps-picker', 'data-state': 'idle' }, [
    tablist,
    panelSearch,
    panelCoords,
    selectionBar,
    statusRegion,
    attributionEl,
  ]);

  renderAttribution(attributionEl, baseAttribution);
  root.replaceChildren(wrapper);

  /* ---------- helpers ---------- */

  function setState(next) {
    wrapper.dataset.state = next;
    progressBar.hidden = next !== 'loading';
  }

  function announce(message, { immediate = false } = {}) {
    clearTimeout(announceTimer);
    if (immediate) {
      statusRegion.textContent = message;
      return;
    }
    announceTimer = setTimeout(() => {
      if (!destroyed) statusRegion.textContent = message;
    }, 120);
  }

  function updateClearButton() {
    clearBtn.hidden = queryInput.value.length === 0;
  }

  function closeListbox() {
    listbox.hidden = true;
    queryInput.setAttribute('aria-expanded', 'false');
    queryInput.removeAttribute('aria-activedescendant');
    activeIndex = -1;
  }

  function setActiveOption(index) {
    const items = listbox.children;
    if (!items.length) {
      activeIndex = -1;
      queryInput.removeAttribute('aria-activedescendant');
      return;
    }
    const clamped = ((index % items.length) + items.length) % items.length;
    for (let i = 0; i < items.length; i++) {
      const isAct = i === clamped;
      items[i].dataset.active = isAct ? 'true' : 'false';
      items[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
    }
    activeIndex = clamped;
    const activeEl = items[clamped];
    queryInput.setAttribute('aria-activedescendant', activeEl.id);
    if (typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function updateSelectionReadout(place) {
    currentSelection = place;
    if (!place) {
      selectionBar.hidden = true;
      selectionBar.replaceChildren();
      return;
    }
    const nameParts = [place.label];
    if (place.country && fold(place.country) !== fold(place.label)) {
      nameParts.push(place.country);
    }
    selectionBar.hidden = false;
    selectionBar.replaceChildren(
      el('span', { className: 'mps-picker__selected-tag', textContent: 'Selected' }),
      el('strong', { className: 'mps-picker__selected-name', textContent: nameParts.join(', ') }),
      el('span', { className: 'mps-picker__selected-coords', textContent: formatCoordinates(place.lat, place.lon) })
    );
  }

  function emitSelect(item) {
    const payload = {
      lat: item.lat,
      lon: item.lon,
      label: item.label,
      country: item.country || '',
    };
    updateSelectionReadout(payload);
    latInput.value = payload.lat.toFixed(6).replace(/\.?0+$/, '');
    lonInput.value = payload.lon.toFixed(6).replace(/\.?0+$/, '');
    if (payload.label !== formatCoordinates(payload.lat, payload.lon)) {
      coordLabelInput.value = payload.label;
    }
    clearCoordErrors();
    closeListbox();
    feedbackBox.hidden = true;
    setState('selected');
    const summary = payload.country ? `${payload.label}, ${payload.country}` : payload.label;
    announce(`Selected ${summary} (${formatCoordinates(payload.lat, payload.lon)}).`, { immediate: true });
    onSelect(payload);
  }

  function switchMode(nextMode, { focusInput = false } = {}) {
    mode = nextMode;
    const isSearch = mode === 'search';
    tabSearch.setAttribute('aria-selected', String(isSearch));
    tabSearch.tabIndex = isSearch ? 0 : -1;
    tabCoords.setAttribute('aria-selected', String(!isSearch));
    tabCoords.tabIndex = isSearch ? -1 : 0;
    panelSearch.hidden = !isSearch;
    panelCoords.hidden = isSearch;
    if (!isSearch) {
      closeListbox();
    }
    if (focusInput) {
      (isSearch ? queryInput : latInput).focus();
    }
  }

  function showFeedback({ kind, message, showRetry = false }) {
    feedbackBox.replaceChildren();
    feedbackBox.className = `mps-picker__feedback mps-picker__feedback--${kind}`;
    const p = el('p', { className: 'mps-picker__feedback-text', textContent: message });
    const actions = el('div', { className: 'mps-picker__feedback-actions' });
    if (showRetry) {
      const retryBtn = el('button', { type: 'button', className: 'mps-picker__btn-inline', textContent: 'Try again' });
      retryBtn.addEventListener('click', () => {
        if (lastQueryAttempt) runSearch(lastQueryAttempt, { immediate: true });
      });
      actions.append(retryBtn);
    }
    const coordsBtn = el('button', {
      type: 'button',
      className: 'mps-picker__btn-inline',
      textContent: 'Enter coordinates instead',
    });
    coordsBtn.addEventListener('click', () => switchMode('coords', { focusInput: true }));
    actions.append(coordsBtn);
    feedbackBox.append(p, actions);
    feedbackBox.hidden = false;
  }

  function renderResults(items, { isDirectCoord = false } = {}) {
    results = items;
    listbox.replaceChildren();
    feedbackBox.hidden = true;

    if (!items.length) {
      closeListbox();
      return;
    }

    // Detect duplicate labels to highlight disambiguating region/country & coordinates
    const counts = new Map();
    for (const r of items) {
      const key = fold(r.label);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const ambiguousLabels = [...counts.entries()].filter(([, n]) => n > 1);

    items.forEach((item, idx) => {
      const isAmbiguous = (counts.get(fold(item.label)) || 0) > 1;
      const primary = el('span', { className: 'mps-picker__opt-primary' }, [
        el('span', { className: 'mps-picker__opt-label', textContent: item.label }),
        item.type ? el('span', { className: 'mps-picker__opt-type', textContent: item.type }) : null,
      ]);

      const metaParts = [];
      if (item.context) {
        metaParts.push(el('span', { className: 'mps-picker__opt-context', textContent: item.context }));
      }
      metaParts.push(el('span', { className: 'mps-picker__opt-coords', textContent: item.coordsText }));

      const secondary = el('span', { className: 'mps-picker__opt-secondary' }, metaParts);

      const li = el(
        'li',
        {
          id: `${idPrefix}-opt-${idx}`,
          role: 'option',
          className: `mps-picker__option${isAmbiguous ? ' mps-picker__option--ambiguous' : ''}`,
          'aria-selected': 'false',
          'data-index': String(idx),
        },
        [primary, secondary]
      );
      listbox.append(li);
    });

    listbox.hidden = false;
    queryInput.setAttribute('aria-expanded', 'true');
    setActiveOption(0);
    setState('results');

    if (isDirectCoord) {
      announce(`Coordinates detected: ${items[0].coordsText}. Press Enter to select.`);
    } else if (ambiguousLabels.length === 1 && items.length > 1) {
      const sampleName = items.find((r) => fold(r.label) === ambiguousLabels[0][0])?.label || items[0].label;
      announce(`${items.length} places found, including multiple named “${sampleName}”. Choose one by region and coordinates.`);
    } else {
      announce(`${items.length} ${items.length === 1 ? 'place' : 'places'} found. Use arrow keys to choose.`);
    }
  }

  async function runSearch(rawQuery) {
    const q = rawQuery.trim();
    lastQueryAttempt = q;

    if (controller) {
      controller.abort();
      controller = null;
    }

    if (!q) {
      results = [];
      closeListbox();
      feedbackBox.hidden = true;
      setState('idle');
      announce('', { immediate: true });
      return;
    }

    // Fast path: if user typed or pasted a valid coordinate pair directly in the search box
    const parsedCoord = parseCoordinates(q);
    if (parsedCoord) {
      lastSearchedQuery = q;
      const coordLabel = formatCoordinates(parsedCoord.lat, parsedCoord.lon);
      renderResults(
        [
          {
            lat: parsedCoord.lat,
            lon: parsedCoord.lon,
            label: coordLabel,
            country: '',
            region: '',
            type: 'coordinates',
            context: 'Direct coordinate entry',
            coordsText: coordLabel,
            attribution: null,
          },
        ],
        { isDirectCoord: true }
      );
      return;
    }

    if (q.length < minQueryLength) {
      results = [];
      closeListbox();
      feedbackBox.hidden = true;
      setState('idle');
      return;
    }

    const seq = ++requestSeq;
    controller = new AbortController();
    feedbackBox.hidden = true;
    setState('loading');

    try {
      const raw = await searchPlaces(q, { signal: controller.signal });
      if (destroyed || seq !== requestSeq) return;

      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : [];
      const respAttr = !Array.isArray(raw) && raw?.attribution ? raw.attribution : null;
      const normalized = list.map(normalizeResult).filter(Boolean);

      if (respAttr) {
        renderAttribution(attributionEl, respAttr);
      } else if (normalized[0]?.attribution) {
        renderAttribution(attributionEl, normalized[0].attribution);
      } else {
        renderAttribution(attributionEl, baseAttribution);
      }

      lastSearchedQuery = q;

      if (!normalized.length) {
        results = [];
        closeListbox();
        setState('empty');
        const msg = `No places found for “${q}”. Check the spelling, add a country, or enter coordinates.`;
        showFeedback({ kind: 'empty', message: msg });
        announce(msg, { immediate: true });
        return;
      }

      renderResults(normalized);
    } catch (err) {
      if (destroyed || seq !== requestSeq) return;
      if (err?.name === 'AbortError') return;
      results = [];
      closeListbox();
      setState('error');
      const detail = err?.message && typeof err.message === 'string' && err.message.length < 120
        ? ` (${err.message})`
        : '';
      const msg = `Place search failed${detail}. Try again or enter coordinates instead.`;
      showFeedback({ kind: 'error', message: msg, showRetry: true });
      announce(msg, { immediate: true });
    }
  }

  /* ---------- coordinate form validation ---------- */

  function setFieldError(input, errEl, message) {
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      errEl.textContent = message;
      errEl.hidden = false;
    } else {
      input.removeAttribute('aria-invalid');
      errEl.textContent = '';
      errEl.hidden = true;
    }
  }

  function clearCoordErrors() {
    setFieldError(latInput, latErr, '');
    setFieldError(lonInput, lonErr, '');
  }

  function validateLat({ showEmpty = false } = {}) {
    const val = latInput.value.trim();
    if (!val) {
      if (showEmpty) {
        setFieldError(latInput, latErr, 'Enter a latitude between -90 and 90.');
        return null;
      }
      setFieldError(latInput, latErr, '');
      return null;
    }
    const parsed = parseSingleCoordinate(val, 'lat');
    if (!parsed) {
      setFieldError(latInput, latErr, 'Latitude must be between -90 and 90 (e.g. 52.2330 or 52°13\'59"N).');
      return null;
    }
    setFieldError(latInput, latErr, '');
    return parsed.value;
  }

  function validateLon({ showEmpty = false } = {}) {
    const val = lonInput.value.trim();
    if (!val) {
      if (showEmpty) {
        setFieldError(lonInput, lonErr, 'Enter a longitude between -180 and 180.');
        return null;
      }
      setFieldError(lonInput, lonErr, '');
      return null;
    }
    const parsed = parseSingleCoordinate(val, 'lon');
    if (!parsed) {
      setFieldError(lonInput, lonErr, 'Longitude must be between -180 and 180 (e.g. 21.0160 or 21°00\'58"E).');
      return null;
    }
    setFieldError(lonInput, lonErr, '');
    return parsed.value;
  }

  function submitCoordinates() {
    latDirty = true;
    lonDirty = true;
    const lat = validateLat({ showEmpty: true });
    const lon = validateLon({ showEmpty: true });
    if (lat === null) {
      latInput.focus();
      announce(latErr.textContent, { immediate: true });
      return;
    }
    if (lon === null) {
      lonInput.focus();
      announce(lonErr.textContent, { immediate: true });
      return;
    }
    const customLabel = coordLabelInput.value.trim();
    const label = customLabel || formatCoordinates(lat, lon);
    emitSelect({ lat, lon, label, country: '' });
  }

  /* ---------- event listeners ---------- */

  const onTabClick = (targetMode) => () => switchMode(targetMode);
  tabSearch.addEventListener('click', onTabClick('search'));
  tabCoords.addEventListener('click', onTabClick('coords'));

  tablist.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      let next = mode;
      if (e.key === 'Home') next = 'search';
      else if (e.key === 'End') next = 'coords';
      else next = mode === 'search' ? 'coords' : 'search';
      switchMode(next);
      (next === 'search' ? tabSearch : tabCoords).focus();
    }
  });

  queryInput.addEventListener('input', () => {
    updateClearButton();
    clearTimeout(debounceTimer);
    const val = queryInput.value;
    if (!val.trim()) {
      runSearch('');
      return;
    }
    if (parseCoordinates(val)) {
      runSearch(val);
      return;
    }
    if (val.trim().length < minQueryLength) {
      if (controller) controller.abort();
      results = [];
      closeListbox();
      feedbackBox.hidden = true;
      setState('idle');
      return;
    }
    debounceTimer = setTimeout(() => runSearch(queryInput.value), debounceMs);
  });

  queryInput.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const isOpen = !listbox.hidden && results.length > 0;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (isOpen) {
        setActiveOption(activeIndex + 1);
      } else if (results.length > 0) {
        listbox.hidden = false;
        queryInput.setAttribute('aria-expanded', 'true');
        setActiveOption(0);
      } else if (queryInput.value.trim().length >= minQueryLength) {
        clearTimeout(debounceTimer);
        runSearch(queryInput.value);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      if (isOpen) {
        e.preventDefault();
        setActiveOption(activeIndex <= 0 ? results.length - 1 : activeIndex - 1);
      }
      return;
    }
    if (e.key === 'Home' && isOpen) {
      e.preventDefault();
      setActiveOption(0);
      return;
    }
    if (e.key === 'End' && isOpen) {
      e.preventDefault();
      setActiveOption(results.length - 1);
      return;
    }
    if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        closeListbox();
      } else if (queryInput.value) {
        e.preventDefault();
        queryInput.value = '';
        updateClearButton();
        runSearch('');
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(debounceTimer);
      if (isOpen && activeIndex >= 0 && results[activeIndex]) {
        const chosen = results[activeIndex];
        queryInput.value = chosen.country ? `${chosen.label}, ${chosen.country}` : chosen.label;
        updateClearButton();
        emitSelect(chosen);
      } else if (queryInput.value.trim() && queryInput.value.trim() === lastSearchedQuery && results.length > 0) {
        const chosen = results[0];
        queryInput.value = chosen.country ? `${chosen.label}, ${chosen.country}` : chosen.label;
        updateClearButton();
        emitSelect(chosen);
      } else {
        runSearch(queryInput.value);
      }
    }
  });

  // Keep input focused when clicking an option so blur doesn't collapse listbox before click
  listbox.addEventListener('mousedown', (e) => {
    if (e.target.closest('[role="option"]')) e.preventDefault();
  });

  listbox.addEventListener('click', (e) => {
    const opt = e.target.closest('[role="option"]');
    if (!opt) return;
    const idx = Number(opt.dataset.index);
    const chosen = results[idx];
    if (!chosen) return;
    queryInput.value = chosen.country ? `${chosen.label}, ${chosen.country}` : chosen.label;
    updateClearButton();
    emitSelect(chosen);
  });

  listbox.addEventListener('pointermove', (e) => {
    const opt = e.target.closest('[role="option"]');
    if (!opt) return;
    const idx = Number(opt.dataset.index);
    if (Number.isInteger(idx) && idx !== activeIndex) {
      setActiveOption(idx);
    }
  });

  clearBtn.addEventListener('click', () => {
    clearTimeout(debounceTimer);
    queryInput.value = '';
    updateClearButton();
    runSearch('');
    queryInput.focus();
  });

  searchBtn.addEventListener('click', () => {
    clearTimeout(debounceTimer);
    const q = queryInput.value.trim();
    if (!q) {
      announce('Type a place name or coordinates first.', { immediate: true });
      queryInput.focus();
      return;
    }
    if (q === lastSearchedQuery && results.length > 0 && !listbox.hidden && activeIndex >= 0) {
      const chosen = results[activeIndex];
      queryInput.value = chosen.country ? `${chosen.label}, ${chosen.country}` : chosen.label;
      updateClearButton();
      emitSelect(chosen);
      return;
    }
    runSearch(q);
  });

  // Smart paste of a full coordinate pair into Latitude field splits into both inputs
  latInput.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text');
    const pair = text ? parseCoordinates(text) : null;
    if (pair) {
      e.preventDefault();
      latInput.value = String(pair.lat);
      lonInput.value = String(pair.lon);
      latDirty = true;
      lonDirty = true;
      validateLat();
      validateLon();
      announce(`Parsed coordinates ${formatCoordinates(pair.lat, pair.lon)}.`, { immediate: true });
    }
  });

  latInput.addEventListener('input', () => {
    latDirty = true;
    if (latInput.getAttribute('aria-invalid') === 'true') validateLat();
  });
  latInput.addEventListener('blur', (e) => {
    if (e.relatedTarget === applyCoordsBtn) return;
    if (latDirty) validateLat();
  });

  lonInput.addEventListener('input', () => {
    lonDirty = true;
    if (lonInput.getAttribute('aria-invalid') === 'true') validateLon();
  });
  lonInput.addEventListener('blur', (e) => {
    if (e.relatedTarget === applyCoordsBtn) return;
    if (lonDirty) validateLon();
  });

  const onCoordKeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCoordinates();
    }
  };
  latInput.addEventListener('keydown', onCoordKeydown);
  lonInput.addEventListener('keydown', onCoordKeydown);
  coordLabelInput.addEventListener('keydown', onCoordKeydown);
  applyCoordsBtn.addEventListener('click', submitCoordinates);

  // Close listbox when clicking outside the picker
  const onDocPointerDown = (e) => {
    if (!wrapper.contains(e.target) && !listbox.hidden) {
      closeListbox();
    }
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  // Apply initialPlace if provided
  if (initialPlace && Number.isFinite(initialPlace.lat) && Number.isFinite(initialPlace.lon)) {
    const norm = normalizeResult(initialPlace);
    if (norm) {
      updateSelectionReadout({
        lat: norm.lat,
        lon: norm.lon,
        label: norm.label,
        country: norm.country,
      });
      latInput.value = norm.lat.toFixed(6).replace(/\.?0+$/, '');
      lonInput.value = norm.lon.toFixed(6).replace(/\.?0+$/, '');
      if (norm.label !== formatCoordinates(norm.lat, norm.lon)) {
        coordLabelInput.value = norm.label;
      }
    }
  }

  /* ---------- public controller ---------- */

  return {
    setSelection(place) {
      if (destroyed) return;
      if (!place) {
        updateSelectionReadout(null);
        return;
      }
      const norm = normalizeResult(place);
      if (!norm) return;
      updateSelectionReadout({
        lat: norm.lat,
        lon: norm.lon,
        label: norm.label,
        country: norm.country,
      });
      latInput.value = norm.lat.toFixed(6).replace(/\.?0+$/, '');
      lonInput.value = norm.lon.toFixed(6).replace(/\.?0+$/, '');
      if (norm.label !== formatCoordinates(norm.lat, norm.lon)) {
        coordLabelInput.value = norm.label;
      }
      clearCoordErrors();
    },

    setQuery(text) {
      if (destroyed) return;
      queryInput.value = String(text ?? '');
      updateClearButton();
    },

    clear() {
      if (destroyed) return;
      clearTimeout(debounceTimer);
      clearTimeout(announceTimer);
      if (controller) {
        controller.abort();
        controller = null;
      }
      results = [];
      lastSearchedQuery = '';
      lastQueryAttempt = '';
      queryInput.value = '';
      updateClearButton();
      closeListbox();
      feedbackBox.hidden = true;
      clearCoordErrors();
      setState('idle');
      statusRegion.textContent = '';
    },

    focus() {
      if (destroyed) return;
      (mode === 'search' ? queryInput : latInput).focus();
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(debounceTimer);
      clearTimeout(announceTimer);
      if (controller) {
        controller.abort();
        controller = null;
      }
      document.removeEventListener('pointerdown', onDocPointerDown);
      root.replaceChildren();
    },
  };
}
