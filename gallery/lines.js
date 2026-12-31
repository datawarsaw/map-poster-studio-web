// SPDX-License-Identifier: MIT
// P17.2 Transit Gallery: ready-made My Line posters. A preset names a line and its looks, never a data
// version, so it is always made from the current library; once opened, a poster keeps its own copy of the
// data. Pure module: the library is handed in.
import { buildLine } from '../js/line.js';
import { asSeries } from '../js/line-atlas.js';

export const LINE_PRESETS = [
  { id: 'warsaw-17', city: 'warsaw', cityName: 'Warszawa', mode: 'tram', line: '17', view: 'network', theme: 'blueprint', lettering: 'didone', note: 'The whole tram network, with line 17 marked.' },
  { id: 'warsaw-m2', city: 'warsaw', cityName: 'Warszawa', mode: 'metro', line: 'M2', from: 'Bemowo', to: 'Bródno', view: 'segment', theme: 'ink', lettering: 'grotesk', note: 'One ride end to end, with every station and the train.' },
  { id: 'warsaw-180', city: 'warsaw', cityName: 'Warszawa', mode: 'bus', line: '180', from: 'Wilanów', to: 'Chomiczówka', view: 'line', theme: 'ivory', lettering: 'didone', note: 'The route from Wilanów, drawn over the bus network.' },
  { id: 'helsinki-4', city: 'helsinki', cityName: 'Helsinki', mode: 'tram', line: '4', from: 'Merisotilaantori', to: 'Saunalahdentie', view: 'line', theme: 'vistula', lettering: 'didone', note: 'From Katajanokka to Munkkiniemi on the tram network.' },
  { id: 'helsinki-m1', city: 'helsinki', cityName: 'Helsinki', mode: 'metro', line: 'M1', from: 'Kivenlahti', to: 'Vuosaari', view: 'segment', theme: 'atlas', lettering: 'grotesk', note: 'The long west–east ride, station by station, with the train.' },
  { id: 'helsinki-500', city: 'helsinki', cityName: 'Helsinki', mode: 'bus', line: '500', view: 'network', theme: 'ink', lettering: 'condensed', note: 'The whole bus network of the region, with line 500 marked.' },
];

/**
 * The trip of a line that a preset shows: the most used variant that calls at `from` and later at `to`.
 * When a timetable no longer has such a ride, the main variant of the first direction is shown whole, and
 * `exact` says so, so that the refresh of the data can report it.
 */
export function presetTrip(preset, file) {
  const named = (v) => v.stops.map((id) => file.stops[id][0]);
  const busiest = [...file.variants].sort((a, b) => b.trips - a.trips);
  if (preset.from) {
    for (const variant of busiest) {
      const names = named(variant), from = names.indexOf(preset.from), to = names.lastIndexOf(preset.to);
      if (from >= 0 && to > from) return { variant, from, to, exact: true };
    }
  }
  const variant = busiest.find((v) => v.dir === busiest.map((x) => x.dir).sort()[0]);
  return { variant, from: 0, to: variant.stops.length - 1, exact: !preset.from };
}

/** The preset as a poster's line, from the library (js/line-ui.js, or files read by a test). */
export async function presetLine(preset, library) {
  const index = await library.index(), entry = index.cities[preset.city];
  if (!entry) throw new Error(`no city ${preset.city}`);
  const city = await library.city(entry);
  const route = city.lines.find((l) => l.mode === preset.mode && l.short === preset.line);
  if (!route) throw new Error(`no ${preset.mode} ${preset.line} in ${preset.city}`);
  const [file, net] = await Promise.all([library.line(entry, route), library.net(entry, city, route.mode)]);
  const { variant, from, to, exact } = presetTrip(preset, file);
  const line = buildLine({ key: preset.city, city, route, file, variant, from, to, net, keep: { view: preset.view, art: true, names: true, date: '', dedication: '', ink: null } });
  return { line: preset.series ? await asSeries(library, line, preset.series) : line, exact };
}
