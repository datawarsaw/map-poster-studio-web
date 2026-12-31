// SPDX-License-Identifier: MIT
// P18 Metro & Tram Collections: the ready-made posters of the two collections. Each is a My Line poster
// drawn in its collection's manner, so it can be edited, saved and exported like any other. As in
// gallery/lines.js a preset names a line and its looks, never a data version. Pure module.

const metro = { mode: 'metro', series: 'metro', theme: 'ink', lettering: 'grotesk' };
const tram = { mode: 'tram', series: 'tram', theme: 'ivory', lettering: 'didone' };

export const SERIES_PRESETS = [
  { id: 'metro-warsaw', ...metro, city: 'warsaw', cityName: 'Warszawa', line: 'M1', view: 'network', note: 'Both lines, every station, and where they meet.' },
  { id: 'metro-helsinki', ...metro, city: 'helsinki', cityName: 'Helsinki', line: 'M1', view: 'network', landscape: true, note: 'West to east, with the shared trunk drawn as two tracks.' },
  { id: 'metro-warsaw-m2', ...metro, city: 'warsaw', cityName: 'Warszawa', line: 'M2', from: 'Bemowo', to: 'Bródno', view: 'line', note: 'Every station, with the trams and trains close by.' },
  { id: 'metro-helsinki-m1', ...metro, city: 'helsinki', cityName: 'Helsinki', line: 'M1', from: 'Kivenlahti', to: 'Vuosaari', view: 'line', note: 'The long line station by station, with its changes.' },
  { id: 'tram-warsaw', ...tram, city: 'warsaw', cityName: 'Warszawa', line: '17', view: 'network', note: 'The weave of every regular line, with line 17 marked.' },
  { id: 'tram-warsaw-9', ...tram, city: 'warsaw', cityName: 'Warszawa', line: '9', view: 'line', note: 'One line across the Vistula, with each stop on a ticket.' },
  { id: 'tram-helsinki', ...tram, city: 'helsinki', cityName: 'Helsinki', line: '4', view: 'network', note: 'The network and its index, with line 4 marked.' },
  { id: 'tram-helsinki-9', ...tram, city: 'helsinki', cityName: 'Helsinki', line: '9', view: 'line', note: 'Line 9 stop by stop, with the lines you can change to.' },
  { id: 'tram-krakow', ...tram, city: 'krakow', cityName: 'Kraków', line: '18', view: 'network', note: 'Kraków’s regular lines from Nowa Huta to Salwator.' },
  { id: 'tram-krakow-18', ...tram, city: 'krakow', cityName: 'Kraków', line: '18', view: 'line', note: 'From Czerwone Maki to Górka Narodowa, stop by stop.' },
  { id: 'tram-tampere', ...tram, city: 'tampere', cityName: 'Tampere', line: '3', view: 'network', note: 'Both lines of Tampere, and the stops they share.' },
  { id: 'tram-tampere-3', ...tram, city: 'tampere', cityName: 'Tampere', line: '3', view: 'line', note: 'Line 3 to Hervantajärvi, stop by stop.' },
];
