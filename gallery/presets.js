// SPDX-License-Identifier: MIT
// P1 inspiration gallery: 12 city presets.
// Each preset maps 1:1 to editor state keys (see js/app.js DEFAULTS).

export const PRESETS = [
  { id:'warsaw', city:'Warszawa', country:'Poland', lat:52.2330, lon:21.0160, half:3000,
    title:'Warszawa', subtitle:'Śródmieście', layout:'gallery', theme:'vistula',
    lettering:'didone', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'krakow', city:'Kraków', country:'Poland', lat:50.0647, lon:19.9450, half:2500,
    title:'Kraków', subtitle:'Stare Miasto', layout:'editorial', theme:'ivory',
    lettering:'didone', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'helsinki', city:'Helsinki', country:'Finland', lat:60.1699, lon:24.9384, half:3500,
    title:'Helsinki', subtitle:'Kampinmalmi', layout:'gallery', theme:'blueprint',
    lettering:'grotesk', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'paris', city:'Paris', country:'France', lat:48.8566, lon:2.3522, half:3000,
    title:'Paris', subtitle:'Le Marais', layout:'editorial', theme:'ivory',
    lettering:'didone', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'london', city:'London', country:'United Kingdom', lat:51.5074, lon:-0.1278, half:4000,
    title:'London', subtitle:'Soho', layout:'classic', theme:'ink',
    lettering:'condensed', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'copenhagen', city:'København', country:'Denmark', lat:55.6761, lon:12.5683, half:3000,
    title:'København', subtitle:'Indre By', layout:'gallery', theme:'vistula',
    lettering:'grotesk', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
];
PRESETS.push(
  { id:'newyork', city:'New York', country:'United States', lat:40.7128, lon:-74.0060, half:3500,
    title:'New York', subtitle:'Manhattan', layout:'editorial', theme:'ink',
    lettering:'condensed', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'tokyo', city:'Tokyo', country:'Japan', lat:35.6762, lon:139.6503, half:4000,
    title:'Tokyo', subtitle:'Shibuya', layout:'gallery', theme:'vermillion',
    lettering:'didone', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'sydney', city:'Sydney', country:'Australia', lat:-33.8688, lon:151.2093, half:3500,
    title:'Sydney', subtitle:'CBD', layout:'classic', theme:'blueprint',
    lettering:'grotesk', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'sanfrancisco', city:'San Francisco', country:'United States', lat:37.7749, lon:-122.4194, half:3000,
    title:'San Francisco', subtitle:'Nob Hill', layout:'gallery', theme:'arteries',
    lettering:'condensed', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'buenosaires', city:'Buenos Aires', country:'Argentina', lat:-34.6037, lon:-58.3816, half:3500,
    title:'Buenos Aires', subtitle:'Recoleta', layout:'editorial', theme:'vermillion',
    lettering:'didone', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
  { id:'capetown', city:'Cape Town', country:'South Africa', lat:-33.9249, lon:18.4241, half:3000,
    title:'Cape Town', subtitle:'City Bowl', layout:'classic', theme:'arteries',
    lettering:'grotesk', size:'a3', landscape:false, border:true, marker:false, dpi:300 },
);

export const PRESET_IDS = PRESETS.map(p => p.id);
export function getPreset(id) { return PRESETS.find(p => p.id === id) || null; }
